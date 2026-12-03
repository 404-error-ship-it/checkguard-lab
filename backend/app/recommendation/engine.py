"""Algorithm Recommendation Engine driven by compatibility and measured benchmarks."""

import json
import time
from typing import Dict, List, Optional, Tuple

from sqlalchemy.orm import Session

from app.algorithms.registry import AlgorithmRegistry, default_registry
from app.analytics.bulk_runner import ExperimentEngine
from app.database.repository import find_compatible_bulk_experiment, save_bulk_experiment
from app.exceptions import InvalidInputError
from app.metrics.confidence import STATISTICAL_VALIDITY_DISCLAIMER
from app.recommendation.compatibility import check_algorithm_compatibility
from app.recommendation.schemas import (
    AlgorithmCompatibilitySchema,
    AlgorithmRecommendationCandidate,
    BenchmarkMetadataSchema,
    CategoryScoreDetail,
    RecommendationConfidenceSchema,
    RecommendRequest,
    RecommendResponse,
)
from app.recommendation.scoring import (
    MIN_EVIDENCE_TRIALS_PER_CATEGORY,
    assess_recommendation_confidence,
    compute_weighted_score,
    resolve_category_weights,
    summarize_weight_impact,
)
from app.simulator.models import ALL_ERROR_CATEGORIES, resolve_error_type
from app.validators.validator import NumberValidator


class RecommendationEngine:
    """Recommends check-digit algorithms using measured detection benchmarks and weighted scoring."""

    def __init__(
        self,
        registry: AlgorithmRegistry = default_registry,
        validator: Optional[NumberValidator] = None,
        experiment_engine: Optional[ExperimentEngine] = None,
    ) -> None:
        self._registry = registry
        self._validator = validator or NumberValidator(registry=registry)
        self._experiment_engine = experiment_engine or ExperimentEngine(
            registry=registry,
            validator=self._validator,
        )

    def _resolve_categories(self, categories: Optional[List[str]]) -> List[str]:
        if categories is None or len(categories) == 0:
            return [et.value for et in ALL_ERROR_CATEGORIES]

        resolved: List[str] = []
        for raw in categories:
            norm = raw.strip().lower()
            try:
                enum_val = resolve_error_type(norm)
            except ValueError as exc:
                raise InvalidInputError(
                    f"Unsupported error category '{raw}'.",
                    code="invalid_error_category",
                    details={"supported": [e.value for e in ALL_ERROR_CATEGORIES] + ["multiple_substitution"]},
                ) from exc
            # Use canonical ErrorType value for simulation/storage while tracking cleanly
            canonical = enum_val.value
            if canonical not in resolved:
                resolved.append(canonical)
        return resolved

    def _normalize_weights_keys(
        self,
        categories: List[str],
        raw_weights: Dict[str, float],
    ) -> Dict[str, float]:
        mapped: Dict[str, float] = {}
        for k, v in raw_weights.items():
            norm = k.strip().lower()
            try:
                canonical = resolve_error_type(norm).value
            except ValueError as exc:
                raise InvalidInputError(
                    f"Unsupported error category in importance_weights: '{k}'.",
                    code="invalid_error_category",
                ) from exc
            mapped[canonical] = v
        return resolve_category_weights(categories, mapped)

    def _measure_avg_validation_ms(self, algorithm_key: str, length: int, seed: int) -> float:
        sample_count = 25
        numbers = self._experiment_engine._generator.generate(
            algorithm_key=algorithm_key,
            count=sample_count,
            length=length,
            seed=seed,
            verify=False,
        )
        t0 = time.perf_counter()
        for num in numbers:
            self._validator.validate(algorithm_key, num)
        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        return round(elapsed_ms / sample_count, 6)

    def _benchmark_candidate(
        self,
        algo_key: str,
        target_length: int,
        categories: List[str],
        request: RecommendRequest,
        db: Optional[Session],
    ) -> Tuple[
        Dict[str, dict],
        float,
        int,
        str,
        Optional[str],
        float,
        float,
    ]:
        """Return (per_cat_stats_dict, overall_rate, sample_size, source, exp_id, exec_ms, avg_val_ms)."""
        t_start = time.perf_counter()

        if db is not None and request.use_stored_benchmarks:
            stored = find_compatible_bulk_experiment(
                db=db,
                algorithm=algo_key,
                number_length=target_length,
                required_error_types=categories,
                min_sample_count=request.benchmark_size,
            )
            if stored is not None:
                rows = json.loads(stored.per_error_type_json)
                summary = json.loads(stored.summary_json)
                by_cat = {row["error_type"]: row for row in rows}
                avg_val_ms = self._measure_avg_validation_ms(
                    algo_key, target_length, request.seed
                )
                exec_ms = round((time.perf_counter() - t_start) * 1000.0, 4)
                return (
                    by_cat,
                    float(summary.get("detection_rate", 0.0)),
                    stored.sample_count,
                    "stored",
                    stored.id,
                    exec_ms,
                    avg_val_ms,
                )

        # Run a fresh deterministic benchmark through ExperimentEngine
        bulk_res = self._experiment_engine.run_bulk(
            algorithm_key=algo_key,
            sample_count=request.benchmark_size,
            length=target_length,
            error_types=categories,
            seed=request.seed,
        )
        avg_val_ms = self._measure_avg_validation_ms(
            algo_key, bulk_res.number_length, request.seed
        )

        exp_id: Optional[str] = None
        if db is not None and request.persist_benchmarks:
            algo_obj = self._registry.get(algo_key)
            saved = save_bulk_experiment(db, bulk_res, algorithm_version=algo_obj.version)
            exp_id = saved.id

        exec_ms = round((time.perf_counter() - t_start) * 1000.0, 4)
        by_cat = {s.error_type: s.to_dict() for s in bulk_res.per_error_type}
        return (
            by_cat,
            float(bulk_res.overall.get("detection_rate", 0.0)),
            bulk_res.sample_count,
            "fresh_simulation",
            exp_id,
            exec_ms,
            avg_val_ms,
        )

    def recommend(
        self,
        request: RecommendRequest,
        db: Optional[Session] = None,
    ) -> RecommendResponse:
        """Evaluate compatible algorithms and recommend the best fit based on measured benchmarks."""
        t_total_start = time.perf_counter()
        categories = self._resolve_categories(request.error_categories)
        weights = self._normalize_weights_keys(categories, request.importance_weights)
        weight_impact = summarize_weight_impact(weights)

        normalized_cat_mins: Dict[str, float] = {}
        for k, v in request.per_category_min_rates.items():
            if not (0.0 <= v <= 1.0):
                raise InvalidInputError(
                    f"per_category_min_rates['{k}'] must be between 0.0 and 1.0.",
                    code="invalid_threshold",
                )
            try:
                canonical = resolve_error_type(k).value
            except ValueError as exc:
                raise InvalidInputError(
                    f"Unsupported error category in per_category_min_rates: '{k}'.",
                    code="invalid_error_category",
                ) from exc
            normalized_cat_mins[canonical] = v

        compatible_algos = []
        incompatible_schemas: List[AlgorithmCompatibilitySchema] = []

        for algo in self._registry.list_algorithms():
            compat = check_algorithm_compatibility(
                algo=algo,
                identifier_format=request.identifier_format,
                number_length=request.number_length,
            )
            if compat.compatible and compat.resolved_length is not None:
                compatible_algos.append((algo, compat))
            else:
                incompatible_schemas.append(
                    AlgorithmCompatibilitySchema(
                        algorithm=compat.algorithm,
                        algorithm_name=compat.algorithm_name,
                        algorithm_version=compat.algorithm_version,
                        compatible=False,
                        resolved_length=compat.resolved_length,
                        reason=compat.reason,
                    )
                )

        if not compatible_algos:
            total_ms = round((time.perf_counter() - t_total_start) * 1000.0, 4)
            empty_conf = assess_recommendation_confidence({}, categories)
            return RecommendResponse(
                status="no_compatible_algorithm",
                recommended_algorithm=None,
                recommended_algorithm_name=None,
                overall_detection_score=None,
                ranked_algorithms=[],
                incompatible_algorithms=incompatible_schemas,
                explanation=(
                    f"No registered algorithm is compatible with identifier format "
                    f"'{request.identifier_format}'"
                    + (
                        f" and length {request.number_length}."
                        if request.number_length is not None
                        else "."
                    )
                ),
                weight_impact_summary=weight_impact,
                algorithm_limitations=[],
                recommendation_confidence=RecommendationConfidenceSchema(**empty_conf),
                benchmark_metadata=BenchmarkMetadataSchema(
                    seed=request.seed,
                    requested_benchmark_size=request.benchmark_size,
                    error_categories=categories,
                    importance_weights=weights,
                    stored_benchmarks_reused=0,
                    total_execution_time_ms=total_ms,
                ),
                disclaimer=STATISTICAL_VALIDITY_DISCLAIMER,
            )

        candidates: List[AlgorithmRecommendationCandidate] = []
        stored_reused = 0
        best_trial_counts: Dict[str, int] = {}

        for algo, compat in compatible_algos:
            assert compat.resolved_length is not None
            (
                by_cat,
                _raw_overall,
                sample_size,
                source,
                exp_id,
                exec_ms,
                avg_val_ms,
            ) = self._benchmark_candidate(
                algo_key=algo.key,
                target_length=compat.resolved_length,
                categories=categories,
                request=request,
                db=db,
            )
            if source == "stored":
                stored_reused += 1

            cat_rates: Dict[str, float] = {}
            cat_trials: Dict[str, int] = {}
            total_eff = 0
            total_det = 0

            for cat in categories:
                row = by_cat.get(cat, {})
                rate = float(row.get("detection_rate", 0.0))
                eff = int(row.get("effective_trials", 0))
                det = int(row.get("detected_total", 0))
                cat_rates[cat] = rate
                cat_trials[cat] = eff
                total_eff += eff
                total_det += det

            overall_rate = round(total_det / total_eff, 6) if total_eff > 0 else 0.0
            score_res = compute_weighted_score(cat_rates, weights)

            cat_details: Dict[str, CategoryScoreDetail] = {}
            for cat in categories:
                row = by_cat.get(cat, {})
                rate = cat_rates[cat]
                cat_details[cat] = CategoryScoreDetail(
                    error_category=cat,
                    detection_rate=rate,
                    detection_rate_pct=round(rate * 100.0, 2),
                    effective_trials=cat_trials[cat],
                    weight=weights[cat],
                    normalized_weight=score_res.normalized_weights[cat],
                    weighted_contribution=score_res.contributions[cat],
                    ci_95_low=float(row.get("ci_95_low", 0.0)),
                    ci_95_high=float(row.get("ci_95_high", 0.0)),
                )

            unmet: List[str] = []
            if overall_rate < request.min_detection_rate:
                unmet.append(
                    f"Measured overall detection rate {overall_rate * 100:.2f}% is below "
                    f"required minimum {request.min_detection_rate * 100:.2f}%."
                )
            for cat, min_req in normalized_cat_mins.items():
                if cat in cat_rates and cat_rates[cat] < min_req:
                    unmet.append(
                        f"{cat} detection rate {cat_rates[cat] * 100:.2f}% is below "
                        f"required {min_req * 100:.2f}%."
                    )
            if (
                request.max_avg_validation_ms is not None
                and avg_val_ms > request.max_avg_validation_ms
            ):
                unmet.append(
                    f"Average validation time {avg_val_ms:.4f} ms exceeds "
                    f"max_avg_validation_ms ({request.max_avg_validation_ms:.4f} ms)."
                )

            candidates.append(
                AlgorithmRecommendationCandidate(
                    algorithm=algo.key,
                    algorithm_name=algo.name,
                    algorithm_version=algo.version,
                    rank=None,
                    compatible=True,
                    compatibility_reason=compat.reason,
                    resolved_length=compat.resolved_length,
                    meets_requirements=len(unmet) == 0,
                    unmet_reasons=unmet,
                    weighted_score=score_res.weighted_score,
                    overall_detection_rate=overall_rate,
                    overall_detection_rate_pct=round(overall_rate * 100.0, 2),
                    detection_rate_by_category=cat_details,
                    weight_contributions=score_res.contributions,
                    benchmark_sample_size=sample_size,
                    benchmark_source=source,  # type: ignore[arg-type]
                    experiment_id=exp_id,
                    execution_time_ms=exec_ms,
                    avg_validation_time_ms=avg_val_ms,
                    limitations=list(algo.known_weaknesses),
                )
            )
            for cat, cnt in cat_trials.items():
                best_trial_counts[cat] = max(best_trial_counts.get(cat, 0), cnt)

        # Rank candidates: requirements met first, then weighted score, then overall rate, then speed
        candidates.sort(
            key=lambda c: (
                not c.meets_requirements,
                -c.weighted_score,
                -c.overall_detection_rate,
                c.avg_validation_time_ms,
                c.algorithm,
            )
        )
        for idx, cand in enumerate(candidates, start=1):
            cand.rank = idx

        top = candidates[0]
        top_trials = {
            cat: detail.effective_trials
            for cat, detail in top.detection_rate_by_category.items()
        }
        conf_dict = assess_recommendation_confidence(top_trials, categories)
        conf_schema = RecommendationConfidenceSchema(**conf_dict)
        total_ms = round((time.perf_counter() - t_total_start) * 1000.0, 4)

        meta = BenchmarkMetadataSchema(
            seed=request.seed,
            requested_benchmark_size=request.benchmark_size,
            error_categories=categories,
            importance_weights=weights,
            stored_benchmarks_reused=stored_reused,
            total_execution_time_ms=total_ms,
        )

        # Do not recommend when benchmark evidence is insufficient
        if conf_schema.level == "insufficient":
            return RecommendResponse(
                status="insufficient_evidence",
                recommended_algorithm=None,
                recommended_algorithm_name=None,
                overall_detection_score=None,
                ranked_algorithms=candidates,
                incompatible_algorithms=incompatible_schemas,
                explanation=(
                    f"Cannot issue a reliable recommendation: minimum effective trials per "
                    f"category ({conf_schema.min_category_trials}) is below the required "
                    f"threshold ({MIN_EVIDENCE_TRIALS_PER_CATEGORY}). Increase benchmark_size "
                    f"to at least {MIN_EVIDENCE_TRIALS_PER_CATEGORY}."
                ),
                weight_impact_summary=weight_impact,
                algorithm_limitations=[],
                recommendation_confidence=conf_schema,
                benchmark_metadata=meta,
                disclaimer=STATISTICAL_VALIDITY_DISCLAIMER,
            )

        if not top.meets_requirements:
            reasons_summary = "; ".join(
                f"{c.algorithm}: {', '.join(c.unmet_reasons)}" for c in candidates
            )
            return RecommendResponse(
                status="requirements_not_met",
                recommended_algorithm=None,
                recommended_algorithm_name=None,
                overall_detection_score=None,
                ranked_algorithms=candidates,
                incompatible_algorithms=incompatible_schemas,
                explanation=(
                    "No compatible algorithm satisfied all configured minimum detection or "
                    f"performance requirements. Details: {reasons_summary}"
                ),
                weight_impact_summary=weight_impact,
                algorithm_limitations=[],
                recommendation_confidence=conf_schema,
                benchmark_metadata=meta,
                disclaimer=STATISTICAL_VALIDITY_DISCLAIMER,
            )

        runner_up_note = ""
        if len(candidates) > 1:
            second = candidates[1]
            runner_up_note = (
                f" Outperformed runner-up {second.algorithm_name} "
                f"(weighted score {second.weighted_score:.2f}/100, "
                f"overall {second.overall_detection_rate_pct:.2f}%)."
            )

        explanation = (
            f"Recommended {top.algorithm_name} (length {top.resolved_length}) based on "
            f"{top.benchmark_sample_size} {top.benchmark_source.replace('_', ' ')} samples per "
            f"category, achieving a normalized weighted score of {top.weighted_score:.2f}/100 "
            f"and overall detection rate of {top.overall_detection_rate_pct:.2f}%."
            f"{runner_up_note}"
        )

        return RecommendResponse(
            status="recommended",
            recommended_algorithm=top.algorithm,
            recommended_algorithm_name=top.algorithm_name,
            overall_detection_score=top.weighted_score,
            ranked_algorithms=candidates,
            incompatible_algorithms=incompatible_schemas,
            explanation=explanation,
            weight_impact_summary=weight_impact,
            algorithm_limitations=top.limitations,
            recommendation_confidence=conf_schema,
            benchmark_metadata=meta,
            disclaimer=STATISTICAL_VALIDITY_DISCLAIMER,
        )
