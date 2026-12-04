"""Smart Error Pattern Analyzer: grouping, statistics, algorithm comparison, and rule-based insights."""

from dataclasses import dataclass
import json
from typing import Any, Dict, Iterable, List, Literal, Optional, Sequence, Tuple

from sqlalchemy import desc
from sqlalchemy.orm import Session

from app.algorithms.registry import AlgorithmRegistry, default_registry
from app.analytics.bulk_runner import ExperimentEngine
from app.analytics.statistics import safe_rate
from app.database.models import ExperimentRecord
from app.database.repository import save_bulk_experiment
from app.exceptions import InvalidInputError
from app.simulator.models import DEFAULT_BULK_ERROR_TYPES, ErrorType, resolve_error_type

PATTERN_CATEGORIES: Tuple[ErrorType, ...] = DEFAULT_BULK_ERROR_TYPES

CATEGORY_LABELS: Dict[str, str] = {
    ErrorType.SINGLE_SUBSTITUTION.value: "Single Digit Substitution",
    ErrorType.DOUBLE_SUBSTITUTION.value: "Double Digit Substitution",
    ErrorType.ADJACENT_TRANSPOSITION.value: "Adjacent Digit Transposition",
    ErrorType.MISSING_DIGIT.value: "Missing Digit",
    ErrorType.EXTRA_DIGIT.value: "Extra Digit",
}


@dataclass(frozen=True)
class TrialOutcome:
    """Normalized simulation outcome record consumed by the pattern analyzer."""

    algorithm: str
    error_type: str
    detected: Optional[bool]
    skipped: bool = False


def compute_category_metrics(
    error_type: str,
    outcomes: Iterable[TrialOutcome],
) -> Dict[str, Any]:
    """Compute detection and missed counts/percentages for one error category."""
    total_tested = 0
    errors_detected = 0
    errors_passed = 0
    skipped_noop = 0

    for item in outcomes:
        if item.skipped or item.detected is None:
            skipped_noop += 1
            continue
        total_tested += 1
        if item.detected:
            errors_detected += 1
        else:
            errors_passed += 1

    detection_rate = safe_rate(errors_detected, total_tested)
    missed_rate = safe_rate(errors_passed, total_tested)

    return {
        "error_type": error_type,
        "label": CATEGORY_LABELS.get(error_type, error_type),
        "total_tested": total_tested,
        "errors_detected": errors_detected,
        "errors_passed": errors_passed,
        "skipped_noop": skipped_noop,
        "detection_percentage": round(detection_rate * 100.0, 2),
        "missed_percentage": round(missed_rate * 100.0, 2),
    }


def _aggregate_counts(rows: List[Dict[str, Any]]) -> Dict[str, Any]:
    """Aggregate pre-counted bucket rows (from SQLite experiments) into category stats."""
    total_tested = sum(int(r.get("total_tested", 0)) for r in rows)
    errors_detected = sum(int(r.get("errors_detected", 0)) for r in rows)
    errors_passed = sum(int(r.get("errors_passed", 0)) for r in rows)
    skipped_noop = sum(int(r.get("skipped_noop", 0)) for r in rows)
    det_rate = safe_rate(errors_detected, total_tested)
    miss_rate = safe_rate(errors_passed, total_tested)
    return {
        "total_tested": total_tested,
        "errors_detected": errors_detected,
        "errors_passed": errors_passed,
        "skipped_noop": skipped_noop,
        "detection_percentage": round(det_rate * 100.0, 2),
        "missed_percentage": round(miss_rate * 100.0, 2),
    }


def build_algorithm_comparison(
    category_keys: Sequence[str],
    per_algo_category: Dict[Tuple[str, str], Dict[str, Any]],
) -> List[Dict[str, Any]]:
    """Build per-category Luhn vs EAN-13 comparison entries."""
    comparison: List[Dict[str, Any]] = []
    for err_key in category_keys:
        luhn_stats = per_algo_category.get(("luhn", err_key))
        ean13_stats = per_algo_category.get(("ean13", err_key))

        luhn_tested = luhn_stats["total_tested"] if luhn_stats else 0
        ean13_tested = ean13_stats["total_tested"] if ean13_stats else 0

        winner: Optional[Literal["luhn", "ean13", "tie"]] = None
        delta_pct = 0.0
        if luhn_tested > 0 and ean13_tested > 0 and luhn_stats and ean13_stats:
            luhn_pct = float(luhn_stats["detection_percentage"])
            ean13_pct = float(ean13_stats["detection_percentage"])
            delta_pct = round(luhn_pct - ean13_pct, 2)
            if abs(delta_pct) < 0.01:
                winner = "tie"
            elif delta_pct > 0:
                winner = "luhn"
            else:
                winner = "ean13"

        comparison.append(
            {
                "error_type": err_key,
                "label": CATEGORY_LABELS.get(err_key, err_key),
                "luhn": luhn_stats,
                "ean13": ean13_stats,
                "winner": winner,
                "delta_pct": delta_pct,
            }
        )
    return comparison


def generate_smart_insights(
    categories: List[Dict[str, Any]],
    comparison: List[Dict[str, Any]],
    overall_by_algorithm: Dict[str, Dict[str, Any]],
) -> List[Dict[str, Any]]:
    """Generate deterministic rule-based insights strictly from observed metrics."""
    tested_categories = [c for c in categories if c["total_tested"] > 0]
    if not tested_categories:
        return [
            {
                "kind": "recommendation",
                "title": "No Experiment Data Yet",
                "detail": (
                    "Run a side-by-side pattern experiment or bulk simulation to generate "
                    "category detection statistics and algorithm comparisons."
                ),
                "metric_label": "0 trials",
            }
        ]

    insights: List[Dict[str, Any]] = []

    # 1. Highest detection rate category
    max_rate = max(c["detection_percentage"] for c in tested_categories)
    top_cats = [c for c in tested_categories if c["detection_percentage"] == max_rate]
    top_names = ", ".join(c["label"] for c in top_cats)
    total_top_caught = sum(c["errors_detected"] for c in top_cats)
    total_top_tested = sum(c["total_tested"] for c in top_cats)
    insights.append(
        {
            "kind": "strength",
            "title": "Highest Detection Rate",
            "detail": (
                f"{top_names} achieved the strongest detection at {max_rate:.2f}% "
                f"({total_top_caught}/{total_top_tested} injected errors caught)."
            ),
            "metric_label": f"{max_rate:.2f}%",
        }
    )

    # 2. Lowest detection rate category
    min_rate = min(c["detection_percentage"] for c in tested_categories)
    weak_cats = [c for c in tested_categories if c["detection_percentage"] == min_rate]
    weak_names = ", ".join(c["label"] for c in weak_cats)
    total_weak_missed = sum(c["errors_passed"] for c in weak_cats)
    total_weak_tested = sum(c["total_tested"] for c in weak_cats)
    insights.append(
        {
            "kind": "weakness",
            "title": "Lowest Detection Rate",
            "detail": (
                f"{weak_names} had the lowest catch rate at {min_rate:.2f}% "
                f"with {total_weak_missed} of {total_weak_tested} errors slipping past validation."
            ),
            "metric_label": f"{min_rate:.2f}%",
        }
    )

    # 3. Overall algorithm comparison (Luhn vs EAN-13)
    luhn_overall = overall_by_algorithm.get("luhn")
    ean13_overall = overall_by_algorithm.get("ean13")
    if (
        luhn_overall
        and ean13_overall
        and luhn_overall["total_tested"] > 0
        and ean13_overall["total_tested"] > 0
    ):
        l_pct = luhn_overall["detection_percentage"]
        e_pct = ean13_overall["detection_percentage"]
        margin = abs(round(l_pct - e_pct, 2))
        if margin < 0.01:
            insights.append(
                {
                    "kind": "comparison",
                    "title": "Algorithm Parity",
                    "detail": (
                        f"Luhn ({l_pct:.2f}%) and EAN-13 ({e_pct:.2f}%) matched overall detection "
                        "across the tested categories."
                    ),
                    "metric_label": "Tie",
                }
            )
        else:
            leader = "EAN-13" if e_pct > l_pct else "Luhn"
            trailer = "Luhn" if leader == "EAN-13" else "EAN-13"
            leader_pct = max(l_pct, e_pct)
            trailer_pct = min(l_pct, e_pct)
            l_wins = sum(1 for row in comparison if row["winner"] == "luhn")
            e_wins = sum(1 for row in comparison if row["winner"] == "ean13")
            insights.append(
                {
                    "kind": "comparison",
                    "title": f"{leader} Outperformed {trailer} Overall",
                    "detail": (
                        f"{leader} caught {leader_pct:.2f}% of all errors vs {trailer} at {trailer_pct:.2f}% "
                        f"(+{margin:.2f} pp; category wins: Luhn {l_wins}, EAN-13 {e_wins})."
                    ),
                    "metric_label": f"+{margin:.2f}%",
                }
            )
    else:
        present = [k for k, v in overall_by_algorithm.items() if v["total_tested"] > 0]
        if len(present) == 1:
            only_key = present[0]
            only_stats = overall_by_algorithm[only_key]
            insights.append(
                {
                    "kind": "comparison",
                    "title": f"Single-Algorithm Summary ({only_key.upper()})",
                    "detail": (
                        f"Only {only_key.upper()} results are present ({only_stats['detection_percentage']:.2f}% "
                        "overall detection). Run both Luhn and EAN-13 to view a head-to-head comparison."
                    ),
                    "metric_label": only_key.upper(),
                }
            )

    # 4. Patterns deserving additional testing (< 98% detection or small sample < 50)
    needs_testing = [
        c
        for c in tested_categories
        if c["detection_percentage"] < 98.0 or c["total_tested"] < 50
    ]
    if needs_testing:
        flagged = sorted(needs_testing, key=lambda c: (c["detection_percentage"], c["total_tested"]))
        reasons = [
            f"{c['label']} ({c['detection_percentage']:.2f}% over {c['total_tested']} trials)"
            for c in flagged[:3]
        ]
        insights.append(
            {
                "kind": "recommendation",
                "title": "Patterns Deserving Additional Testing",
                "detail": (
                    "Prioritize deeper testing or secondary validation for: "
                    + "; ".join(reasons)
                    + "."
                ),
                "metric_label": f"{len(needs_testing)} flagged",
            }
        )
    else:
        insights.append(
            {
                "kind": "strength",
                "title": "High Coverage Across Tested Patterns",
                "detail": (
                    "All tested error categories exceeded 98.0% detection with adequate sample depth."
                ),
                "metric_label": ">=98%",
            }
        )

    return insights


class SmartPatternAnalyzer:
    """Orchestrates pattern analysis over live simulations, supplied trials, or stored SQLite runs."""

    def __init__(
        self,
        registry: AlgorithmRegistry = default_registry,
        experiment_engine: Optional[ExperimentEngine] = None,
    ) -> None:
        self._registry = registry
        self._engine = experiment_engine or ExperimentEngine(registry=registry)

    @staticmethod
    def resolve_categories(categories: Optional[Sequence[str]]) -> List[str]:
        """Resolve and validate requested categories against the 5 supported error patterns."""
        allowed = {et.value for et in PATTERN_CATEGORIES}
        if categories is None or len(categories) == 0:
            return [et.value for et in PATTERN_CATEGORIES]

        resolved: List[str] = []
        for raw in categories:
            try:
                enum_val = resolve_error_type(raw)
            except ValueError as exc:
                raise InvalidInputError(
                    f"Unsupported error category '{raw}'.",
                    code="invalid_error_category",
                    details={"supported": sorted(allowed)},
                ) from exc
            if enum_val.value not in allowed:
                raise InvalidInputError(
                    f"Error category '{enum_val.value}' is outside the 5 analyzer pattern categories.",
                    code="unsupported_pattern_category",
                    details={"supported": sorted(allowed)},
                )
            if enum_val.value not in resolved:
                resolved.append(enum_val.value)
        return resolved

    def _finalize_report(
        self,
        source: str,
        category_keys: List[str],
        per_algo_category: Dict[Tuple[str, str], Dict[str, Any]],
        experiments_analyzed: int,
        experiment_ids: Optional[List[str]] = None,
    ) -> Dict[str, Any]:
        """Compile combined categories, algorithm comparison, overall winner, and insights."""
        combined_categories: List[Dict[str, Any]] = []
        for err_key in category_keys:
            matching_rows = [
                stats
                for (algo_key, cat_key), stats in per_algo_category.items()
                if cat_key == err_key
            ]
            agg = _aggregate_counts(matching_rows)
            combined_categories.append(
                {
                    "error_type": err_key,
                    "label": CATEGORY_LABELS.get(err_key, err_key),
                    **agg,
                }
            )

        comparison = build_algorithm_comparison(category_keys, per_algo_category)

        present_algos = sorted({algo for algo, _ in per_algo_category})
        overall_by_algorithm: Dict[str, Dict[str, Any]] = {}
        for algo_key in present_algos:
            algo_rows = [
                stats
                for (a_key, _cat), stats in per_algo_category.items()
                if a_key == algo_key
            ]
            overall_by_algorithm[algo_key] = _aggregate_counts(algo_rows)

        overall_winner: Optional[Literal["luhn", "ean13", "tie"]] = None
        l_all = overall_by_algorithm.get("luhn")
        e_all = overall_by_algorithm.get("ean13")
        if l_all and e_all and l_all["total_tested"] > 0 and e_all["total_tested"] > 0:
            diff = round(l_all["detection_percentage"] - e_all["detection_percentage"], 2)
            if abs(diff) < 0.01:
                overall_winner = "tie"
            elif diff > 0:
                overall_winner = "luhn"
            else:
                overall_winner = "ean13"

        total_trials = sum(c["total_tested"] for c in combined_categories)
        status: Literal["ready", "empty"] = "ready" if total_trials > 0 else "empty"
        insights = generate_smart_insights(
            categories=combined_categories,
            comparison=comparison,
            overall_by_algorithm=overall_by_algorithm,
        )

        return {
            "status": status,
            "source": source,
            "experiments_analyzed": experiments_analyzed,
            "experiment_ids": experiment_ids or [],
            "algorithms_compared": present_algos,
            "categories": combined_categories,
            "algorithm_comparison": comparison,
            "overall_by_algorithm": overall_by_algorithm,
            "overall_winner": overall_winner,
            "insights": insights,
        }

    def analyze_outcomes(
        self,
        outcomes: Sequence[TrialOutcome],
        categories: Optional[Sequence[str]] = None,
    ) -> Dict[str, Any]:
        """Group and analyze explicit simulation outcomes (useful for deterministic testing and batch input)."""
        category_keys = self.resolve_categories(categories)
        allowed = set(category_keys)

        grouped: Dict[Tuple[str, str], List[TrialOutcome]] = {}
        for item in outcomes:
            algo_key = item.algorithm.strip().lower()
            try:
                err_enum = resolve_error_type(item.error_type)
            except ValueError as exc:
                raise InvalidInputError(
                    f"Unsupported error category '{item.error_type}' in outcome.",
                    code="invalid_error_category",
                ) from exc
            if err_enum.value not in allowed:
                continue
            grouped.setdefault((algo_key, err_enum.value), []).append(item)

        per_algo_category: Dict[Tuple[str, str], Dict[str, Any]] = {
            (algo_key, err_key): compute_category_metrics(err_key, items)
            for (algo_key, err_key), items in grouped.items()
        }

        return self._finalize_report(
            source="outcomes",
            category_keys=category_keys,
            per_algo_category=per_algo_category,
            experiments_analyzed=1 if outcomes else 0,
        )

    def summarize_stored_experiments(
        self,
        db: Session,
        categories: Optional[Sequence[str]] = None,
        limit: int = 50,
    ) -> Dict[str, Any]:
        """Aggregate and compare stored SQLite experiment results."""
        category_keys = self.resolve_categories(categories)
        records: List[ExperimentRecord] = (
            db.query(ExperimentRecord)
            .order_by(desc(ExperimentRecord.created_at))
            .limit(limit)
            .all()
        )

        bucket_rows: Dict[Tuple[str, str], List[Dict[str, Any]]] = {}
        exp_ids: List[str] = []
        for rec in records:
            exp_ids.append(rec.id)
            rows = json.loads(rec.per_error_type_json)
            for row in rows:
                algo_key = str(row.get("algorithm", "")).strip().lower()
                err_key = str(row.get("error_type", "")).strip().lower()
                if err_key not in category_keys:
                    continue
                bucket_rows.setdefault((algo_key, err_key), []).append(
                    {
                        "total_tested": int(row.get("effective_trials", 0)),
                        "errors_detected": int(row.get("detected_total", 0)),
                        "errors_passed": int(row.get("undetected", 0)),
                        "skipped_noop": int(row.get("skipped_noop", 0)),
                    }
                )

        per_algo_category = {
            key: _aggregate_counts(rows) for key, rows in bucket_rows.items()
        }

        return self._finalize_report(
            source="stored",
            category_keys=category_keys,
            per_algo_category=per_algo_category,
            experiments_analyzed=len(records),
            experiment_ids=exp_ids,
        )

    def run_comparison_analysis(
        self,
        db: Optional[Session],
        algorithms: Optional[Sequence[str]] = None,
        sample_count: int = 200,
        number_length: Optional[int] = 13,
        categories: Optional[Sequence[str]] = None,
        seed: int = 42,
        persist: bool = True,
    ) -> Dict[str, Any]:
        """Run reproducible simulations across selected algorithms via ExperimentEngine and analyze patterns."""
        category_keys = self.resolve_categories(categories)
        target_algos = algorithms if algorithms is not None else ["luhn", "ean13"]
        algo_keys = [a.strip().lower() for a in target_algos if a.strip()]
        if len(algo_keys) == 0:
            raise InvalidInputError(
                "At least one algorithm must be specified.",
                code="invalid_algorithms",
            )

        # Validate all algorithms upfront before executing simulations
        resolved_algos = [self._registry.get(key) for key in algo_keys]

        per_algo_category: Dict[Tuple[str, str], Dict[str, Any]] = {}
        saved_ids: List[str] = []

        for algo in resolved_algos:
            target_len = number_length if number_length is not None else algo.default_length
            bulk_res = self._engine.run_bulk(
                algorithm_key=algo.key,
                sample_count=sample_count,
                length=target_len,
                error_types=category_keys,
                seed=seed,
            )
            if persist and db is not None:
                saved = save_bulk_experiment(db, bulk_res, algorithm_version=algo.version)
                saved_ids.append(saved.id)

            for stat in bulk_res.per_error_type:
                per_algo_category[(algo.key, stat.error_type)] = {
                    "total_tested": stat.effective_trials,
                    "errors_detected": stat.detected_total,
                    "errors_passed": stat.undetected,
                    "skipped_noop": stat.skipped_noop,
                    "detection_percentage": round(stat.detection_rate * 100.0, 2),
                    "missed_percentage": round(safe_rate(stat.undetected, stat.effective_trials) * 100.0, 2),
                }

        return self._finalize_report(
            source="fresh_simulation",
            category_keys=category_keys,
            per_algo_category=per_algo_category,
            experiments_analyzed=len(resolved_algos),
            experiment_ids=saved_ids,
        )
