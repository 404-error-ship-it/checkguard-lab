"""Unit tests for weighted scoring, weight validation, and recommendation confidence."""

import pytest

from app.exceptions import InvalidInputError
from app.recommendation.scoring import (
    MIN_EVIDENCE_TRIALS_PER_CATEGORY,
    assess_recommendation_confidence,
    compute_weighted_score,
    resolve_category_weights,
    summarize_weight_impact,
)


def test_weighted_score_normalizes_between_zero_and_hundred():
    weights = resolve_category_weights(
        ["single_substitution", "adjacent_transposition", "double_substitution", "missing_digit"],
        {
            "single_substitution": 5,
            "adjacent_transposition": 4,
            "double_substitution": 3,
            "missing_digit": 2,
        },
    )
    rates = {
        "single_substitution": 1.0,
        "adjacent_transposition": 0.9,
        "double_substitution": 0.8,
        "missing_digit": 1.0,
    }
    res = compute_weighted_score(rates, weights)
    expected = ((1.0 * 5 + 0.9 * 4 + 0.8 * 3 + 1.0 * 2) / 14.0) * 100.0
    assert res.weighted_score == pytest.approx(expected, abs=1e-3)
    assert 0.0 <= res.weighted_score <= 100.0
    assert sum(res.normalized_weights.values()) == pytest.approx(1.0, abs=1e-4)
    assert sum(res.contributions.values()) == pytest.approx(res.weighted_score, abs=1e-2)


def test_changing_weights_changes_priority_order_and_explanation():
    rates_a = {"single_substitution": 1.0, "missing_digit": 0.5}
    rates_b = {"single_substitution": 0.6, "missing_digit": 1.0}

    weights_sub_heavy = {"single_substitution": 5.0, "missing_digit": 1.0}
    weights_del_heavy = {"single_substitution": 1.0, "missing_digit": 5.0}

    assert (
        compute_weighted_score(rates_a, weights_sub_heavy).weighted_score
        > compute_weighted_score(rates_b, weights_sub_heavy).weighted_score
    )
    assert (
        compute_weighted_score(rates_b, weights_del_heavy).weighted_score
        > compute_weighted_score(rates_a, weights_del_heavy).weighted_score
    )

    summary = summarize_weight_impact(weights_sub_heavy)
    assert "single_substitution" in summary
    assert "missing_digit" in summary


def test_invalid_weights_raise_errors():
    with pytest.raises(InvalidInputError) as exc_neg:
        resolve_category_weights(["single_substitution"], {"single_substitution": -1.0})
    assert exc_neg.value.code == "invalid_weight"

    with pytest.raises(InvalidInputError) as exc_zero:
        resolve_category_weights(
            ["single_substitution", "missing_digit"],
            {"single_substitution": 0.0, "missing_digit": 0.0},
        )
    assert exc_zero.value.code == "invalid_weights_sum"


def test_confidence_levels_and_insufficient_evidence():
    cats = ["single_substitution", "adjacent_transposition"]

    insuff = assess_recommendation_confidence(
        {"single_substitution": MIN_EVIDENCE_TRIALS_PER_CATEGORY - 1, "adjacent_transposition": 50},
        cats,
    )
    assert insuff["level"] == "insufficient"
    assert insuff["benchmark_coverage"] == 0.5

    low = assess_recommendation_confidence(
        {"single_substitution": 25, "adjacent_transposition": 25},
        cats,
    )
    assert low["level"] == "low"
    assert low["benchmark_coverage"] == 1.0

    moderate = assess_recommendation_confidence(
        {"single_substitution": 60, "adjacent_transposition": 100},
        cats,
    )
    assert moderate["level"] == "moderate"

    high = assess_recommendation_confidence(
        {"single_substitution": 250, "adjacent_transposition": 250},
        cats,
    )
    assert high["level"] == "high"
    assert "authentic" in str(high["note"]).lower()
