"""Exhaustive single-substitution and adjacent-transposition verification tests."""

import pytest

from app.analytics.bulk_runner import ExperimentEngine
from app.validators.validator import NumberValidator


@pytest.fixture
def engine() -> ExperimentEngine:
    return ExperimentEngine()


@pytest.fixture
def validator() -> NumberValidator:
    return NumberValidator()


def test_exhaustive_luhn_single_substitution_16_digits_144_all_detected(
    engine: ExperimentEngine, validator: NumberValidator
):
    # 16-digit valid Luhn number -> 16 * 9 = 144 single substitutions, 100% detected
    number = "4111111111111111"
    assert validator.validate("luhn", number).is_valid is True

    res = engine.run_exhaustive("luhn", number)
    sub = res.single_substitution_stats
    assert sub.attempted_trials == 144
    assert sub.skipped_noop == 0
    assert sub.effective_trials == 144
    assert sub.detected_total == 144
    assert sub.detected_by_check_digit == 144
    assert sub.undetected == 0
    assert sub.detection_rate == 1.0
    assert res.undetected_substitutions == []


def test_exhaustive_ean13_single_substitution_117_all_detected(
    engine: ExperimentEngine, validator: NumberValidator
):
    # 13-digit valid EAN-13 number -> 13 * 9 = 117 single substitutions, 100% detected
    number = "4006381333931"
    assert validator.validate("ean13", number).is_valid is True

    res = engine.run_exhaustive("ean13", number)
    sub = res.single_substitution_stats
    assert sub.attempted_trials == 117
    assert sub.skipped_noop == 0
    assert sub.effective_trials == 117
    assert sub.detected_total == 117
    assert sub.detected_by_check_digit == 117
    assert sub.undetected == 0
    assert sub.detection_rate == 1.0
    assert res.undetected_substitutions == []


def test_exhaustive_luhn_transpositions_only_0_9_undetected_including_check_digit(
    engine: ExperimentEngine, validator: NumberValidator
):
    # Construct a 16-digit valid Luhn number ending in '90' (so last pair touches check digit 0)
    # and also containing '09' and '11' (equal pair skipped as no-op).
    # First find a valid 16-digit number ending in '90':
    # Payload '09112345678900' -> compute check digit for '09112345678900' (14) + one digit before 9?
    # Better: payload '09112345678901' + x + '9' where check digit == '0'.
    base = None
    for d in range(10):
        candidate_payload = f"0911234567890{d}9"
        comp = validator.compute_check_digit("luhn", candidate_payload)
        if comp.check_digit == "0":
            base = comp.complete_number
            break
    assert base is not None
    assert base.endswith("90")
    assert "09" in base
    assert "11" in base

    res = engine.run_exhaustive("luhn", base)
    trans = res.adjacent_transposition_stats
    # Equal adjacent pairs are skipped, never counted as undetected
    expected_noop = sum(1 for i in range(len(base) - 1) if base[i] == base[i + 1])
    assert trans.skipped_noop == expected_noop
    assert trans.effective_trials == (len(base) - 1) - expected_noop

    # Every undetected transposition MUST be a {0, 9} pair
    assert len(res.undetected_transpositions) >= 2
    for case in res.undetected_transpositions:
        assert set(case.original_digits) == {"0", "9"}
    # Confirm the pair touching the check digit (indices 14, 15) was undetected
    assert any(case.positions == [14, 15] for case in res.undetected_transpositions)

    # Also verify every {0, 9} unequal adjacent pair in `base` IS in undetected_transpositions
    expected_09_positions = [
        [i, i + 1]
        for i in range(len(base) - 1)
        if {base[i], base[i + 1]} == {"0", "9"}
    ]
    actual_positions = [case.positions for case in res.undetected_transpositions]
    assert actual_positions == expected_09_positions


def test_exhaustive_ean13_transpositions_only_diff_5_undetected_including_check_digit(
    engine: ExperimentEngine, validator: NumberValidator
):
    # Construct a valid EAN-13 number containing all diff-5 pairs (0/5, 1/6, 2/7, 3/8, 4/9),
    # equal digits ('00'), AND a diff-5 pair touching the check digit (index 11-12)!
    # Let's pick 12-digit payload ending in '2' so check digit '7' creates a 2/7 pair at indices 11-12:
    # Adjust index 10 to make check digit == 7:
    base = None
    for d in range(10):
        payload = f"0516384900{d}2"
        comp = validator.compute_check_digit("ean13", payload)
        if comp.check_digit == "7":
            base = comp.complete_number
            break
    assert base is not None
    assert len(base) == 13
    assert base.endswith("27")  # diff 5 touching the check digit!

    res = engine.run_exhaustive("ean13", base)
    trans = res.adjacent_transposition_stats
    expected_noop = sum(1 for i in range(12) if base[i] == base[i + 1])
    assert trans.skipped_noop == expected_noop
    assert trans.effective_trials == 12 - expected_noop

    expected_diff5_positions = [
        [i, i + 1]
        for i in range(12)
        if abs(int(base[i]) - int(base[i + 1])) == 5
    ]
    actual_positions = [case.positions for case in res.undetected_transpositions]
    assert actual_positions == expected_diff5_positions
    assert [11, 12] in actual_positions
    for case in res.undetected_transpositions:
        a, b = int(case.original_digits[0]), int(case.original_digits[1])
        assert abs(a - b) == 5
