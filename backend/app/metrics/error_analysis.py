"""Per-category error analysis and synthetic representative example extraction."""

from typing import Dict, List, Sequence

from app.metrics.confidence import compute_rate_confidence
from app.metrics.schemas import CategoryErrorAnalysisSchema, RepresentativeExampleSchema
from app.simulator.models import SimulationResult

_MAX_EXAMPLES_PER_BUCKET = 3


def analyze_category_simulations(
    error_category: str,
    results: Sequence[SimulationResult],
    max_examples: int = _MAX_EXAMPLES_PER_BUCKET,
    synthetic_examples_allowed: bool = True,
) -> tuple[CategoryErrorAnalysisSchema, Dict[str, int]]:
    """Aggregate one error category into detection stats, Wilson CI, and synthetic examples."""
    total_cases = 0
    skipped = 0
    detected_total = 0
    by_check = 0
    by_length = 0
    undetected = 0
    detected_examples: List[RepresentativeExampleSchema] = []
    undetected_examples: List[RepresentativeExampleSchema] = []

    for res in results:
        total_cases += 1
        if res.skipped:
            skipped += 1
            continue

        if res.detected:
            detected_total += 1
            if res.detected_by == "check_digit":
                by_check += 1
            elif res.detected_by == "length_check":
                by_length += 1

            if synthetic_examples_allowed and len(detected_examples) < max_examples:
                detected_examples.append(
                    RepresentativeExampleSchema(
                        error_category=error_category,
                        synthetic_original=res.original_number,
                        synthetic_mutated=res.mutated_number,
                        detected=True,
                        detected_by=res.detected_by,
                        positions_affected=list(res.positions_affected),
                        change_summary=res.change_summary,
                    )
                )
        else:
            undetected += 1
            if synthetic_examples_allowed and len(undetected_examples) < max_examples:
                undetected_examples.append(
                    RepresentativeExampleSchema(
                        error_category=error_category,
                        synthetic_original=res.original_number,
                        synthetic_mutated=res.mutated_number,
                        detected=False,
                        detected_by=None,
                        positions_affected=list(res.positions_affected),
                        change_summary=res.change_summary,
                    )
                )

    effective = total_cases - skipped
    conf = compute_rate_confidence(detected_total, effective, label=error_category)
    undetected_pct = round((undetected / effective) * 100.0, 4) if effective > 0 else 0.0
    check_pct = round((by_check / effective) * 100.0, 4) if effective > 0 else 0.0
    length_pct = round((by_length / effective) * 100.0, 4) if effective > 0 else 0.0

    schema = CategoryErrorAnalysisSchema(
        error_category=error_category,
        total_cases_tested=total_cases,
        skipped_noop=skipped,
        effective_cases_tested=effective,
        cases_detected=detected_total,
        cases_detected_by_check_digit=by_check,
        cases_detected_by_length_check=by_length,
        cases_undetected=undetected,
        detection_percentage=conf.rate_pct,
        undetected_error_percentage=undetected_pct,
        check_digit_detection_percentage=check_pct,
        length_check_detection_percentage=length_pct,
        confidence_interval=conf.__dict__,
        representative_detected_examples=detected_examples,
        representative_undetected_examples=undetected_examples,
    )
    counts = {
        "total_cases": total_cases,
        "skipped": skipped,
        "effective": effective,
        "detected": detected_total,
        "undetected": undetected,
    }
    return schema, counts
