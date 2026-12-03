"""Unit tests for Wilson confidence intervals and small-sample warnings."""

from app.metrics.confidence import (
    SMALL_SAMPLE_THRESHOLD,
    STATISTICAL_VALIDITY_DISCLAIMER,
    build_sample_warnings,
    compute_rate_confidence,
)


def test_wilson_confidence_bounds_and_zero_trials():
    zero_conf = compute_rate_confidence(0, 0, label="empty")
    assert zero_conf.rate == 0.0
    assert zero_conf.ci_low == 0.0
    assert zero_conf.ci_high == 0.0
    assert zero_conf.sample_adequacy == "none"
    assert zero_conf.warning is not None

    full_conf = compute_rate_confidence(100, 100, label="single_substitution")
    assert full_conf.rate_pct == 100.0
    assert 0.95 < full_conf.ci_low < 1.0
    assert full_conf.ci_high == 1.0
    assert full_conf.sample_adequacy == "moderate"
    assert full_conf.warning is None


def test_small_sample_warning_triggered_below_threshold():
    small_n = SMALL_SAMPLE_THRESHOLD - 5
    conf = compute_rate_confidence(small_n - 1, small_n, label="adjacent_transposition")
    assert conf.sample_adequacy == "small"
    assert conf.warning is not None
    assert "small sample size" in conf.warning.lower()

    warnings = build_sample_warnings(small_n, [("adjacent_transposition", conf)])
    assert len(warnings) >= 2


def test_disclaimer_distinguishes_checksum_validity_from_authenticity():
    lower = STATISTICAL_VALIDITY_DISCLAIMER.lower()
    assert "authentic" in lower
    assert "does not" in lower
