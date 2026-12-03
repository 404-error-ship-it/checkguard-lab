"""Statistical confidence interval and sample-adequacy helpers."""

from dataclasses import dataclass
from typing import List

from app.analytics.statistics import safe_rate, wilson_confidence_interval

DEFAULT_CONFIDENCE_LEVEL = 0.95
SMALL_SAMPLE_THRESHOLD = 30
MODERATE_SAMPLE_THRESHOLD = 200

STATISTICAL_VALIDITY_DISCLAIMER = (
    "Statistical confidence intervals quantify uncertainty in measured error-detection rates "
    "under controlled synthetic mutations. A checksum or confidence interval measures mathematical "
    "format/transcription error detection only and does NOT represent the probability that an "
    "individual identifier is authentic, genuine, or secure against intentional tampering."
)


@dataclass(frozen=True)
class RateConfidence:
    """Wilson score interval and sample-adequacy metadata for a measured proportion."""

    sample_size: int
    successes: int
    rate: float
    rate_pct: float
    ci_low: float
    ci_high: float
    ci_low_pct: float
    ci_high_pct: float
    confidence_level: float
    method: str
    sample_adequacy: str
    warning: str | None


def classify_sample_adequacy(sample_size: int) -> str:
    """Classify statistical sample adequacy without conflating it with authenticity."""
    if sample_size <= 0:
        return "none"
    if sample_size < SMALL_SAMPLE_THRESHOLD:
        return "small"
    if sample_size < MODERATE_SAMPLE_THRESHOLD:
        return "moderate"
    return "adequate"


def compute_rate_confidence(
    successes: int,
    sample_size: int,
    label: str = "metric",
    z: float = 1.96,
) -> RateConfidence:
    """Compute Wilson score 95% CI and small-sample warnings safely (zero-division safe)."""
    rate = safe_rate(successes, sample_size)
    ci_low, ci_high = wilson_confidence_interval(successes, sample_size, z=z)
    adequacy = classify_sample_adequacy(sample_size)

    warning: str | None = None
    if sample_size <= 0:
        warning = (
            f"Zero effective trials recorded for {label}; detection rate and confidence interval "
            "default to 0.0%."
        )
    elif sample_size < SMALL_SAMPLE_THRESHOLD:
        warning = (
            f"Small sample size for {label} (n={sample_size} < {SMALL_SAMPLE_THRESHOLD}): "
            f"95% Wilson CI [{ci_low * 100:.2f}%, {ci_high * 100:.2f}%] is wide; "
            "increase sample size for more stable rate estimates."
        )

    return RateConfidence(
        sample_size=sample_size,
        successes=successes,
        rate=rate,
        rate_pct=round(rate * 100.0, 4),
        ci_low=ci_low,
        ci_high=ci_high,
        ci_low_pct=round(ci_low * 100.0, 4),
        ci_high_pct=round(ci_high * 100.0, 4),
        confidence_level=DEFAULT_CONFIDENCE_LEVEL,
        method="wilson_score_95",
        sample_adequacy=adequacy,
        warning=warning,
    )


def build_sample_warnings(
    overall_effective_trials: int,
    category_confidences: List[tuple[str, RateConfidence]],
) -> List[str]:
    """Collect distinct warnings for zero-trial and small-sample conditions."""
    warnings: List[str] = []
    if overall_effective_trials == 0:
        warnings.append(
            "No effective error trials were executed (zero-error experiment); rates are 0.0%."
        )
    elif overall_effective_trials < SMALL_SAMPLE_THRESHOLD:
        warnings.append(
            f"Overall sample size (n={overall_effective_trials}) is below {SMALL_SAMPLE_THRESHOLD}; "
            "aggregate estimates carry high statistical uncertainty."
        )

    for _category, conf in category_confidences:
        if conf.warning and conf.warning not in warnings:
            warnings.append(conf.warning)
    return warnings
