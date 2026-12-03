"""Zero-division-safe statistical calculations for error-detection experiments."""

import math
from dataclasses import asdict, dataclass
from typing import Dict, Iterable, List, Tuple

from app.simulator.models import SimulationResult


def safe_rate(numerator: int, denominator: int) -> float:
    """Compute numerator / denominator rounded to 6 decimals, returning 0.0 when denominator <= 0."""
    if denominator <= 0:
        return 0.0
    return round(numerator / denominator, 6)


def wilson_confidence_interval(
    successes: int,
    total: int,
    z: float = 1.96,
) -> Tuple[float, float]:
    """Return 95% Wilson score confidence interval (low, high) in [0, 1], safe for total == 0."""
    if total <= 0:
        return (0.0, 0.0)
    p = successes / total
    z2 = z * z
    denom = 1.0 + z2 / total
    center = (p + z2 / (2.0 * total)) / denom
    half_width = (z * math.sqrt((p * (1.0 - p) + z2 / (4.0 * total)) / total)) / denom
    low = max(0.0, round(center - half_width, 6))
    high = min(1.0, round(center + half_width, 6))
    return (low, high)


@dataclass(frozen=True)
class ErrorTypeStatistics:
    """Aggregated detection metrics for one (algorithm, error_type) bucket."""

    algorithm: str
    error_type: str
    attempted_trials: int
    skipped_noop: int
    effective_trials: int
    detected_total: int
    detected_by_check_digit: int
    detected_by_length_check: int
    undetected: int
    detection_rate: float
    check_digit_detection_rate: float
    length_check_detection_rate: float
    ci_95_low: float
    ci_95_high: float

    def to_dict(self) -> Dict[str, object]:
        return asdict(self)


def aggregate_simulation_results(
    algorithm: str,
    error_type: str,
    results: Iterable[SimulationResult],
) -> ErrorTypeStatistics:
    """Aggregate individual SimulationResult items into clean, no-op-aware metrics."""
    attempted = 0
    skipped = 0
    detected_total = 0
    by_check_digit = 0
    by_length_check = 0
    undetected = 0

    for res in results:
        attempted += 1
        if res.skipped:
            skipped += 1
            continue
        if res.detected:
            detected_total += 1
            if res.detected_by == "check_digit":
                by_check_digit += 1
            elif res.detected_by == "length_check":
                by_length_check += 1
        else:
            undetected += 1

    effective = attempted - skipped
    detection_rate = safe_rate(detected_total, effective)
    check_digit_rate = safe_rate(by_check_digit, effective)
    length_rate = safe_rate(by_length_check, effective)
    ci_low, ci_high = wilson_confidence_interval(detected_total, effective)

    return ErrorTypeStatistics(
        algorithm=algorithm,
        error_type=error_type,
        attempted_trials=attempted,
        skipped_noop=skipped,
        effective_trials=effective,
        detected_total=detected_total,
        detected_by_check_digit=by_check_digit,
        detected_by_length_check=by_length_check,
        undetected=undetected,
        detection_rate=detection_rate,
        check_digit_detection_rate=check_digit_rate,
        length_check_detection_rate=length_rate,
        ci_95_low=ci_low,
        ci_95_high=ci_high,
    )


def summarize_overall(stats_list: List[ErrorTypeStatistics]) -> Dict[str, object]:
    """Compute overall totals across multiple error-type buckets."""
    attempted = sum(s.attempted_trials for s in stats_list)
    skipped = sum(s.skipped_noop for s in stats_list)
    effective = sum(s.effective_trials for s in stats_list)
    detected_total = sum(s.detected_total for s in stats_list)
    by_check = sum(s.detected_by_check_digit for s in stats_list)
    by_length = sum(s.detected_by_length_check for s in stats_list)
    undetected = sum(s.undetected for s in stats_list)
    ci_low, ci_high = wilson_confidence_interval(detected_total, effective)

    return {
        "attempted_trials": attempted,
        "skipped_noop": skipped,
        "effective_trials": effective,
        "detected_total": detected_total,
        "detected_by_check_digit": by_check,
        "detected_by_length_check": by_length,
        "undetected": undetected,
        "detection_rate": safe_rate(detected_total, effective),
        "check_digit_detection_rate": safe_rate(by_check, effective),
        "length_check_detection_rate": safe_rate(by_length, effective),
        "ci_95_low": ci_low,
        "ci_95_high": ci_high,
    }
