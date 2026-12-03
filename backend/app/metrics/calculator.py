"""Error Detection Confidence & Metrics Engine."""

import random
import time
from typing import Dict, List, Optional, Sequence

from sqlalchemy import desc
from sqlalchemy.orm import Session

from app.algorithms.registry import AlgorithmRegistry, default_registry
from app.analytics.bulk_runner import BulkExperimentResult
from app.analytics.statistics import aggregate_simulation_results, summarize_overall
from app.config import get_settings
from app.database.models import ExperimentRecord
from app.database.repository import (
    compute_stored_analytics,
    get_experiment_or_404,
    save_bulk_experiment,
)
from app.exceptions import InvalidInputError
from app.generators.number_generator import NumberGenerator
from app.metrics.confidence import (
    STATISTICAL_VALIDITY_DISCLAIMER,
    RateConfidence,
    build_sample_warnings,
    compute_rate_confidence,
)
from app.metrics.error_analysis import analyze_category_simulations
from app.metrics.schemas import (
    CategoryErrorAnalysisSchema,
    ConfidenceIntervalSchema,
    MetricsAnalyzeRequest,
    MetricsAnalyzeResponse,
    MetricsSummaryResponse,
    SimulationRecordInput,
    SummaryAlgorithmBucket,
    SummaryCategoryBucket,
)
from app.simulator.error_simulator import ErrorSimulator
from app.simulator.models import (
    ALL_ERROR_CATEGORIES,
    ErrorType,
    SimulationResult,
    resolve_error_type,
)
from app.validators.validator import NumberValidator


class MetricsEngine:
    """Evaluates check-digit algorithms under controlled simulations with statistical CIs."""

    def __init__(
        self,
        registry: AlgorithmRegistry = default_registry,
        validator: Optional[NumberValidator] = None,
        generator: Optional[NumberGenerator] = None,
        simulator: Optional[ErrorSimulator] = None,
    ) -> None:
        self._registry = registry
        self._validator = validator or NumberValidator(registry=registry)
        self._generator = generator or NumberGenerator(registry=registry, validator=self._validator)
        self._simulator = simulator or ErrorSimulator(validator=self._validator)
        self._settings = get_settings()

    @staticmethod
    def _pct(numerator: int, denominator: int) -> float:
        if denominator <= 0:
            return 0.0
        return round((numerator / denominator) * 100.0, 4)

    @staticmethod
    def _conf_to_schema(conf: RateConfidence) -> ConfidenceIntervalSchema:
        return ConfidenceIntervalSchema(**conf.__dict__)

    def _resolve_categories(self, categories: Optional[Sequence[str]]) -> List[tuple[str, ErrorType]]:
        if categories is None:
            return [(et.value, et) for et in ALL_ERROR_CATEGORIES]
        if len(categories) == 0:
            return []

        resolved: List[tuple[str, ErrorType]] = []
        seen_names = set()
        for raw_cat in categories:
            normalized = raw_cat.strip().lower()
            try:
                enum_val = resolve_error_type(normalized)
            except ValueError as exc:
                raise InvalidInputError(
                    f"Unsupported error category '{raw_cat}'.",
                    code="invalid_error_category",
                    details={"supported": [e.value for e in ALL_ERROR_CATEGORIES] + ["multiple_substitution"]},
                ) from exc
            if normalized not in seen_names:
                seen_names.add(normalized)
                resolved.append((normalized, enum_val))
        return resolved

    def analyze(
        self,
        request: MetricsAnalyzeRequest,
        db: Optional[Session] = None,
    ) -> MetricsAnalyzeResponse:
        """Analyze controlled simulations, stored experiment, or caller-supplied outcomes."""
        if request.experiment_id is not None:
            if db is None:
                raise InvalidInputError(
                    "Database session is required when analyzing a persisted experiment_id.",
                    code="database_unavailable",
                )
            return self._analyze_stored_experiment(request.experiment_id, db)

        if request.simulation_results is not None:
            return self._analyze_supplied_results(
                algorithm_key=request.algorithm or "luhn",
                records=request.simulation_results,
            )

        return self._run_and_analyze_fresh(request, db=db)

    def _run_and_analyze_fresh(
        self,
        request: MetricsAnalyzeRequest,
        db: Optional[Session] = None,
    ) -> MetricsAnalyzeResponse:
        algo = self._registry.get(request.algorithm or "luhn")
        resolved_categories = self._resolve_categories(request.error_categories)

        total_planned_trials = request.sample_size * len(resolved_categories)
        if total_planned_trials > self._settings.max_batch_trials:
            raise InvalidInputError(
                f"Total trials ({total_planned_trials}) exceeds limit ({self._settings.max_batch_trials}).",
                code="trial_limit_exceeded",
            )

        start_total = time.perf_counter()

        # Generate synthetic valid numbers using an isolated RNG seeded from request.seed
        valid_numbers = self._generator.generate(
            algorithm_key=algo.key,
            count=request.sample_size,
            length=request.number_length,
            seed=request.seed,
            verify=False,
        )
        resolved_length = len(valid_numbers[0]) if valid_numbers else None

        # Measure real validation throughput and False Rejection Rate on valid originals
        valid_rejected = 0
        validation_elapsed_ms = 0.0
        validation_calls = 0

        for num in valid_numbers:
            t0 = time.perf_counter()
            v_res = self._validator.validate(algo.key, num)
            validation_elapsed_ms += (time.perf_counter() - t0) * 1000.0
            validation_calls += 1
            if not v_res.is_valid:
                valid_rejected += 1

        mutation_rng = random.Random(f"{request.seed}:{algo.key}:metrics")
        per_category_analysis: List[CategoryErrorAnalysisSchema] = []
        category_confs: List[tuple[str, RateConfidence]] = []
        category_rate_map: Dict[str, float] = {}
        bulk_stats = []

        total_test_cases = len(valid_numbers)
        total_errors_introduced = 0
        total_errors_detected = 0
        total_errors_undetected = 0
        skipped_noop = 0

        for label, err_enum in resolved_categories:
            sim_results: List[SimulationResult] = []
            for num in valid_numbers:
                t0 = time.perf_counter()
                res = self._simulator.simulate(
                    algo.key,
                    num,
                    err_enum,
                    rng=mutation_rng,
                )
                validation_elapsed_ms += (time.perf_counter() - t0) * 1000.0
                validation_calls += 1
                sim_results.append(res)

            cat_schema, counts = analyze_category_simulations(
                error_category=label,
                results=sim_results,
                synthetic_examples_allowed=True,
            )
            per_category_analysis.append(cat_schema)
            category_rate_map[label] = cat_schema.detection_percentage
            cat_conf = compute_rate_confidence(
                counts["detected"], counts["effective"], label=label
            )
            category_confs.append((label, cat_conf))

            total_test_cases += counts["total_cases"]
            skipped_noop += counts["skipped"]
            total_errors_introduced += counts["effective"]
            total_errors_detected += counts["detected"]
            total_errors_undetected += counts["undetected"]

            bulk_stats.append(aggregate_simulation_results(algo.key, label, sim_results))

        total_elapsed_ms = round((time.perf_counter() - start_total) * 1000.0, 4)
        avg_validation_ms = (
            round(validation_elapsed_ms / validation_calls, 6) if validation_calls > 0 else 0.0
        )

        saved_experiment_id: Optional[str] = None
        if request.persist and db is not None and len(bulk_stats) > 0 and resolved_length is not None:
            import hashlib

            digest = hashlib.sha256("|".join(valid_numbers).encode("utf-8")).hexdigest()[:16]
            bulk_res = BulkExperimentResult(
                algorithm=algo.key,
                seed=request.seed,
                sample_count=request.sample_size,
                number_length=resolved_length,
                error_types=[label for label, _ in resolved_categories],
                per_error_type=bulk_stats,
                overall=summarize_overall(bulk_stats),
                sample_digest=digest,
            )
            saved = save_bulk_experiment(db, bulk_res, algorithm_version=algo.version)
            saved_experiment_id = saved.id

        overall_conf = compute_rate_confidence(
            total_errors_detected, total_errors_introduced, label="overall"
        )
        warnings = build_sample_warnings(total_errors_introduced, category_confs)

        detection_pct = self._pct(total_errors_detected, total_errors_introduced)
        undetected_pct = self._pct(total_errors_undetected, total_errors_introduced)
        far_pct = self._pct(total_errors_undetected, total_errors_introduced)
        frr_pct = self._pct(valid_rejected, len(valid_numbers))

        return MetricsAnalyzeResponse(
            algorithm=algo.key,
            algorithm_version=algo.version,
            source="fresh_simulation",
            experiment_id=saved_experiment_id,
            sample_size=request.sample_size,
            number_length=resolved_length,
            seed=request.seed,
            total_test_cases=total_test_cases,
            total_valid_original_numbers=len(valid_numbers),
            total_errors_introduced=total_errors_introduced,
            total_errors_detected=total_errors_detected,
            total_errors_undetected=total_errors_undetected,
            skipped_noop_cases=skipped_noop,
            detection_rate_pct=detection_pct,
            undetected_error_rate_pct=undetected_pct,
            false_acceptance_rate_pct=far_pct,
            false_rejection_rate_pct=frr_pct,
            overall_confidence_interval=self._conf_to_schema(overall_conf),
            error_detection_rate_by_category=category_rate_map,
            error_detection_rate_by_algorithm={algo.key: detection_pct},
            per_category_analysis=per_category_analysis,
            execution_time_ms=total_elapsed_ms,
            avg_validation_time_ms=avg_validation_ms,
            warnings=warnings,
            disclaimer=STATISTICAL_VALIDITY_DISCLAIMER,
        )

    def _analyze_supplied_results(
        self,
        algorithm_key: str,
        records: Sequence[SimulationRecordInput],
    ) -> MetricsAnalyzeResponse:
        algo = self._registry.get(algorithm_key)
        start_total = time.perf_counter()

        total_valid_originals = 0
        valid_rejected = 0
        total_errors_introduced = 0
        total_errors_detected = 0
        total_errors_undetected = 0
        skipped_noop = 0
        measured_validation_times: List[float] = []

        by_cat: Dict[str, List[SimulationResult]] = {}

        for rec in records:
            cat_name = rec.error_category.strip().lower()
            try:
                err_enum = resolve_error_type(cat_name)
            except ValueError as exc:
                raise InvalidInputError(
                    f"Unsupported error_category '{rec.error_category}'.",
                    code="invalid_error_category",
                ) from exc

            if rec.validation_time_ms is not None:
                measured_validation_times.append(rec.validation_time_ms)

            # Evaluate original validity either via explicit flag or real validator if number given
            if rec.is_original_valid is not None:
                if rec.is_original_valid:
                    total_valid_originals += 1
                    if rec.original_rejected:
                        valid_rejected += 1
            elif rec.original_number is not None:
                t0 = time.perf_counter()
                orig_v = self._validator.validate(algo.key, rec.original_number)
                measured_validation_times.append((time.perf_counter() - t0) * 1000.0)
                if orig_v.is_valid:
                    total_valid_originals += 1

            # Determine detection on mutated number via supplied flag or real validator
            detected = rec.detected
            detected_by = rec.detected_by
            if not rec.skipped and detected is None:
                if rec.mutated_number is None:
                    raise InvalidInputError(
                        "Each non-skipped simulation record must provide either 'detected' or 'mutated_number'.",
                        code="invalid_simulation_record",
                    )
                t0 = time.perf_counter()
                mut_v = self._validator.validate(algo.key, rec.mutated_number)
                measured_validation_times.append((time.perf_counter() - t0) * 1000.0)
                detected = not mut_v.is_valid
                detected_by = mut_v.detected_by

            sim_obj = SimulationResult(
                algorithm=algo.key,
                error_type=err_enum,
                original_number=rec.original_number or "[redacted]",
                mutated_number=rec.mutated_number or "[redacted]",
                skipped=rec.skipped,
                skip_reason="Skipped by caller" if rec.skipped else None,
                detected=None if rec.skipped else bool(detected),
                detected_by=None if rec.skipped else detected_by,
                positions_affected=list(rec.positions_affected),
                change_summary=rec.change_summary or f"{cat_name} trial",
            )
            by_cat.setdefault(cat_name, []).append(sim_obj)

        per_category_analysis: List[CategoryErrorAnalysisSchema] = []
        category_confs: List[tuple[str, RateConfidence]] = []
        category_rate_map: Dict[str, float] = {}

        for cat_name, items in by_cat.items():
            # Do not echo raw caller-submitted numbers in representative examples
            cat_schema, counts = analyze_category_simulations(
                error_category=cat_name,
                results=items,
                synthetic_examples_allowed=False,
            )
            per_category_analysis.append(cat_schema)
            category_rate_map[cat_name] = cat_schema.detection_percentage
            cat_conf = compute_rate_confidence(
                counts["detected"], counts["effective"], label=cat_name
            )
            category_confs.append((cat_name, cat_conf))

            skipped_noop += counts["skipped"]
            total_errors_introduced += counts["effective"]
            total_errors_detected += counts["detected"]
            total_errors_undetected += counts["undetected"]

        total_elapsed_ms = round((time.perf_counter() - start_total) * 1000.0, 4)
        avg_val_ms = (
            round(sum(measured_validation_times) / len(measured_validation_times), 6)
            if measured_validation_times
            else 0.0
        )

        overall_conf = compute_rate_confidence(
            total_errors_detected, total_errors_introduced, label="overall"
        )
        warnings = build_sample_warnings(total_errors_introduced, category_confs)

        detection_pct = self._pct(total_errors_detected, total_errors_introduced)
        return MetricsAnalyzeResponse(
            algorithm=algo.key,
            algorithm_version=algo.version,
            source="supplied_simulation_results",
            experiment_id=None,
            sample_size=len(records),
            number_length=None,
            seed=None,
            total_test_cases=len(records),
            total_valid_original_numbers=total_valid_originals,
            total_errors_introduced=total_errors_introduced,
            total_errors_detected=total_errors_detected,
            total_errors_undetected=total_errors_undetected,
            skipped_noop_cases=skipped_noop,
            detection_rate_pct=detection_pct,
            undetected_error_rate_pct=self._pct(total_errors_undetected, total_errors_introduced),
            false_acceptance_rate_pct=self._pct(total_errors_undetected, total_errors_introduced),
            false_rejection_rate_pct=self._pct(valid_rejected, total_valid_originals),
            overall_confidence_interval=self._conf_to_schema(overall_conf),
            error_detection_rate_by_category=category_rate_map,
            error_detection_rate_by_algorithm={algo.key: detection_pct},
            per_category_analysis=per_category_analysis,
            execution_time_ms=total_elapsed_ms,
            avg_validation_time_ms=avg_val_ms,
            warnings=warnings,
            disclaimer=STATISTICAL_VALIDITY_DISCLAIMER,
        )

    def _analyze_stored_experiment(
        self,
        experiment_id: str,
        db: Session,
    ) -> MetricsAnalyzeResponse:
        import json

        start_total = time.perf_counter()
        rec = get_experiment_or_404(db, experiment_id)
        algo = self._registry.get(rec.algorithm)
        params = json.loads(rec.parameters_json)
        rows = json.loads(rec.per_error_type_json)

        per_category_analysis: List[CategoryErrorAnalysisSchema] = []
        category_confs: List[tuple[str, RateConfidence]] = []
        category_rate_map: Dict[str, float] = {}

        total_errors_introduced = 0
        total_errors_detected = 0
        total_errors_undetected = 0
        skipped_noop = 0
        total_attempted = 0

        for row in rows:
            cat = row["error_type"]
            attempted = int(row.get("attempted_trials", 0))
            skipped = int(row.get("skipped_noop", 0))
            effective = int(row.get("effective_trials", 0))
            detected = int(row.get("detected_total", 0))
            by_check = int(row.get("detected_by_check_digit", 0))
            by_length = int(row.get("detected_by_length_check", 0))
            undetected = int(row.get("undetected", 0))

            conf = compute_rate_confidence(detected, effective, label=cat)
            category_confs.append((cat, conf))
            category_rate_map[cat] = conf.rate_pct

            per_category_analysis.append(
                CategoryErrorAnalysisSchema(
                    error_category=cat,
                    total_cases_tested=attempted,
                    skipped_noop=skipped,
                    effective_cases_tested=effective,
                    cases_detected=detected,
                    cases_detected_by_check_digit=by_check,
                    cases_detected_by_length_check=by_length,
                    cases_undetected=undetected,
                    detection_percentage=conf.rate_pct,
                    undetected_error_percentage=self._pct(undetected, effective),
                    check_digit_detection_percentage=self._pct(by_check, effective),
                    length_check_detection_percentage=self._pct(by_length, effective),
                    confidence_interval=self._conf_to_schema(conf),
                    representative_detected_examples=[],
                    representative_undetected_examples=[],
                )
            )
            total_attempted += attempted
            skipped_noop += skipped
            total_errors_introduced += effective
            total_errors_detected += detected
            total_errors_undetected += undetected

        overall_conf = compute_rate_confidence(
            total_errors_detected, total_errors_introduced, label="overall"
        )
        warnings = build_sample_warnings(total_errors_introduced, category_confs)
        detection_pct = self._pct(total_errors_detected, total_errors_introduced)
        elapsed_ms = round((time.perf_counter() - start_total) * 1000.0, 4)

        return MetricsAnalyzeResponse(
            algorithm=algo.key,
            algorithm_version=str(params.get("algorithm_version", algo.version)),
            source="stored_experiment",
            experiment_id=rec.id,
            sample_size=rec.sample_count,
            number_length=rec.number_length,
            seed=rec.seed,
            total_test_cases=rec.sample_count + total_attempted,
            total_valid_original_numbers=rec.sample_count,
            total_errors_introduced=total_errors_introduced,
            total_errors_detected=total_errors_detected,
            total_errors_undetected=total_errors_undetected,
            skipped_noop_cases=skipped_noop,
            detection_rate_pct=detection_pct,
            undetected_error_rate_pct=self._pct(total_errors_undetected, total_errors_introduced),
            false_acceptance_rate_pct=self._pct(total_errors_undetected, total_errors_introduced),
            false_rejection_rate_pct=0.0,
            overall_confidence_interval=self._conf_to_schema(overall_conf),
            error_detection_rate_by_category=category_rate_map,
            error_detection_rate_by_algorithm={algo.key: detection_pct},
            per_category_analysis=per_category_analysis,
            execution_time_ms=elapsed_ms,
            avg_validation_time_ms=0.0,
            warnings=warnings,
            disclaimer=STATISTICAL_VALIDITY_DISCLAIMER,
        )

    def summarize_history(
        self,
        db: Session,
        algorithm: Optional[str] = None,
    ) -> MetricsSummaryResponse:
        """Aggregate metrics and Wilson CIs across all persisted SQLite experiments."""
        raw = compute_stored_analytics(db, algorithm=algorithm)
        buckets = raw["by_algorithm_and_error_type"]

        query = db.query(ExperimentRecord)
        if algorithm:
            query = query.filter(ExperimentRecord.algorithm == algorithm.strip().lower())
        latest = query.order_by(desc(ExperimentRecord.created_at)).first()

        algo_agg: Dict[str, Dict[str, int]] = {}
        by_algo_cat: List[SummaryCategoryBucket] = []
        warnings: List[str] = []

        for b in buckets:
            algo_key = b["algorithm"]
            err_cat = b["error_type"]
            eff = int(b["effective_trials"])
            det = int(b["detected_total"])
            undet = int(b["undetected"])
            exp_cnt = int(b["experiments_count"])

            conf = compute_rate_confidence(det, eff, label=f"{algo_key}:{err_cat}")
            if conf.warning:
                warnings.append(conf.warning)

            by_algo_cat.append(
                SummaryCategoryBucket(
                    algorithm=algo_key,
                    error_category=err_cat,
                    experiments_count=exp_cnt,
                    effective_trials=eff,
                    detected_total=det,
                    undetected=undet,
                    detection_rate_pct=conf.rate_pct,
                    undetected_error_rate_pct=self._pct(undet, eff),
                    confidence_interval=self._conf_to_schema(conf),
                )
            )

            entry = algo_agg.setdefault(
                algo_key,
                {"experiments": 0, "effective": 0, "detected": 0, "undetected": 0},
            )
            entry["experiments"] = max(entry["experiments"], exp_cnt)
            entry["effective"] += eff
            entry["detected"] += det
            entry["undetected"] += undet

        # Count exact distinct experiment records per algorithm
        algo_counts: Dict[str, int] = {}
        for rec in query.all():
            algo_counts[rec.algorithm] = algo_counts.get(rec.algorithm, 0) + 1

        by_algo: List[SummaryAlgorithmBucket] = []
        for algo_key, totals in sorted(algo_agg.items()):
            eff = totals["effective"]
            det = totals["detected"]
            undet = totals["undetected"]
            conf = compute_rate_confidence(det, eff, label=algo_key)
            by_algo.append(
                SummaryAlgorithmBucket(
                    algorithm=algo_key,
                    experiments_count=algo_counts.get(algo_key, totals["experiments"]),
                    total_errors_introduced=eff,
                    total_errors_detected=det,
                    total_errors_undetected=undet,
                    detection_rate_pct=conf.rate_pct,
                    undetected_error_rate_pct=self._pct(undet, eff),
                    false_acceptance_rate_pct=self._pct(undet, eff),
                    confidence_interval=self._conf_to_schema(conf),
                )
            )

        if raw["total_experiments"] == 0:
            warnings.append("No persisted experiments found; run a benchmark or metrics analysis first.")

        return MetricsSummaryResponse(
            total_experiments=raw["total_experiments"],
            algorithm_filter=algorithm,
            last_experiment_at=latest.created_at if latest else None,
            by_algorithm=by_algo,
            by_algorithm_and_category=by_algo_cat,
            warnings=warnings,
            disclaimer=STATISTICAL_VALIDITY_DISCLAIMER,
        )
