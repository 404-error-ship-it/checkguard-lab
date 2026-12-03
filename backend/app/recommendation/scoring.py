"""Weighted scoring and benchmark-coverage confidence calculations."""

from dataclasses import dataclass
from typing import Dict, List

from app.exceptions import InvalidInputError
from app.metrics.confidence import STATISTICAL_VALIDITY_DISCLAIMER

MIN_EVIDENCE_TRIALS_PER_CATEGORY = 20
MODERATE_EVIDENCE_TRIALS = 50
HIGH_EVIDENCE_TRIALS = 200


@dataclass(frozen=True)
class WeightedScoreResult:
    """Normalized [0, 100] weighted detection score and per-category breakdown."""

    weighted_score: float
    normalized_weights: Dict[str, float]
    contributions: Dict[str, float]


def resolve_category_weights(
    categories: List[str],
    user_weights: Dict[str, float],
) -> Dict[str, float]:
    """Validate and resolve importance weights for each selected error category."""
    resolved: Dict[str, float] = {}
    normalized_user = {k.strip().lower(): v for k, v in user_weights.items()}

    for k, v in normalized_user.items():
        if v < 0:
            raise InvalidInputError(
                f"Importance weight for '{k}' must be non-negative (got {v}).",
                code="invalid_weight",
            )

    for cat in categories:
        weight = normalized_user.get(cat, 1.0)
        resolved[cat] = float(weight)

    if sum(resolved.values()) <= 0.0:
        raise InvalidInputError(
            "At least one selected error category must have a positive importance weight.",
            code="invalid_weights_sum",
        )
    return resolved


def compute_weighted_score(
    category_rates: Dict[str, float],
    weights: Dict[str, float],
) -> WeightedScoreResult:
    """Compute a normalized weighted detection score in [0, 100]."""
    total_weight = sum(weights.get(cat, 0.0) for cat in weights)
    if total_weight <= 0.0:
        return WeightedScoreResult(
            weighted_score=0.0,
            normalized_weights={cat: 0.0 for cat in weights},
            contributions={cat: 0.0 for cat in weights},
        )

    normalized_weights: Dict[str, float] = {}
    contributions: Dict[str, float] = {}
    total_score = 0.0

    for cat, weight in weights.items():
        norm_w = weight / total_weight
        rate = max(0.0, min(1.0, float(category_rates.get(cat, 0.0))))
        contrib = round(rate * norm_w * 100.0, 4)
        normalized_weights[cat] = round(norm_w, 6)
        contributions[cat] = contrib
        total_score += rate * norm_w * 100.0

    return WeightedScoreResult(
        weighted_score=round(total_score, 4),
        normalized_weights=normalized_weights,
        contributions=contributions,
    )


def summarize_weight_impact(weights: Dict[str, float]) -> str:
    """Explain how the configured weights influence algorithm ranking."""
    total = sum(weights.values())
    if total <= 0:
        return "No positive weights supplied."
    ordered = sorted(weights.items(), key=lambda kv: (-kv[1], kv[0]))
    top_parts = [
        f"{cat} ({(w / total) * 100:.1f}% share, weight {w:g})"
        for cat, w in ordered
    ]
    return "Weighted score prioritizes categories in order: " + ", ".join(top_parts) + "."


def assess_recommendation_confidence(
    category_trial_counts: Dict[str, int],
    requested_categories: List[str],
) -> Dict[str, object]:
    """Assess recommendation reliability from benchmark coverage and effective sample size."""
    if not requested_categories:
        return {
            "level": "insufficient",
            "benchmark_coverage": 0.0,
            "total_effective_trials": 0,
            "min_category_trials": 0,
            "minimum_required_trials_per_category": MIN_EVIDENCE_TRIALS_PER_CATEGORY,
            "note": (
                "No error categories were evaluated. " + STATISTICAL_VALIDITY_DISCLAIMER
            ),
        }

    counts = [int(category_trial_counts.get(cat, 0)) for cat in requested_categories]
    covered = sum(1 for c in counts if c >= MIN_EVIDENCE_TRIALS_PER_CATEGORY)
    coverage = round(covered / len(requested_categories), 4)
    min_trials = min(counts) if counts else 0
    total_trials = sum(counts)

    if coverage < 1.0 or min_trials < MIN_EVIDENCE_TRIALS_PER_CATEGORY:
        level = "insufficient"
        note = (
            f"Insufficient benchmark evidence: minimum trials per category is {min_trials} "
            f"(requires >= {MIN_EVIDENCE_TRIALS_PER_CATEGORY}). "
        )
    elif min_trials >= HIGH_EVIDENCE_TRIALS:
        level = "high"
        note = (
            f"High benchmark coverage ({min_trials}+ effective trials per category). "
        )
    elif min_trials >= MODERATE_EVIDENCE_TRIALS:
        level = "moderate"
        note = (
            f"Moderate benchmark coverage ({min_trials} effective trials in smallest category). "
        )
    else:
        level = "low"
        note = (
            f"Low benchmark coverage ({min_trials} effective trials in smallest category; "
            f"{HIGH_EVIDENCE_TRIALS}+ recommended for tight confidence intervals). "
        )

    return {
        "level": level,
        "benchmark_coverage": coverage,
        "total_effective_trials": total_trials,
        "min_category_trials": min_trials,
        "minimum_required_trials_per_category": MIN_EVIDENCE_TRIALS_PER_CATEGORY,
        "note": note + STATISTICAL_VALIDITY_DISCLAIMER,
    }
