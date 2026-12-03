"""Tests for the 5-error-type simulation engine."""

import pytest

from app.exceptions import InvalidInputError
from app.simulator.error_simulator import ErrorSimulator
from app.simulator.models import ErrorType


@pytest.fixture
def simulator() -> ErrorSimulator:
    return ErrorSimulator()


def test_invalid_original_number_is_rejected(simulator: ErrorSimulator):
    with pytest.raises(InvalidInputError) as exc_info:
        simulator.simulate("luhn", "4111111111111112", ErrorType.SINGLE_SUBSTITUTION)
    assert exc_info.value.code == "invalid_original_number"

    with pytest.raises(InvalidInputError):
        simulator.simulate("ean13", "4006381333932", ErrorType.SINGLE_SUBSTITUTION)

    with pytest.raises(InvalidInputError):
        simulator.simulate("ean13", "abc", ErrorType.MISSING_DIGIT)


def test_swap_of_identical_digits_is_skipped(simulator: ErrorSimulator):
    # Explicit position pointing to identical digits '1' and '1'
    res = simulator.simulate(
        "luhn",
        "4111111111111111",
        ErrorType.ADJACENT_TRANSPOSITION,
        position=1,
    )
    assert res.skipped is True
    assert res.detected is None
    assert res.detected_by is None
    assert res.mutated_number == "4111111111111111"
    assert "no-op" in (res.skip_reason or "").lower()

    # All-zero valid Luhn and valid EAN-13 have no unequal adjacent pairs
    res_all_zero = simulator.simulate(
        "ean13",
        "0000000000000",
        ErrorType.ADJACENT_TRANSPOSITION,
    )
    assert res_all_zero.skipped is True
    assert res_all_zero.detected is None


def test_single_substitution_always_detected_for_both_algorithms(simulator: ErrorSimulator):
    luhn_num = "79927398713"
    for pos in range(len(luhn_num)):
        for d in "0123456789":
            if d == luhn_num[pos]:
                continue
            res = simulator.simulate(
                "luhn",
                luhn_num,
                ErrorType.SINGLE_SUBSTITUTION,
                position=pos,
                replacement_digit=d,
            )
            assert res.skipped is False
            assert res.detected is True
            assert res.detected_by == "check_digit"

    ean_num = "4006381333931"
    for pos in range(len(ean_num)):
        for d in "0123456789":
            if d == ean_num[pos]:
                continue
            res = simulator.simulate(
                "ean13",
                ean_num,
                ErrorType.SINGLE_SUBSTITUTION,
                position=pos,
                replacement_digit=d,
            )
            assert res.skipped is False
            assert res.detected is True
            assert res.detected_by == "check_digit"


def test_missing_and_extra_digit_on_ean13_detected_by_length_check(simulator: ErrorSimulator):
    missing = simulator.simulate("ean13", "4006381333931", ErrorType.MISSING_DIGIT, seed=7)
    assert missing.skipped is False
    assert missing.detected is True
    assert missing.detected_by == "length_check"
    assert len(missing.mutated_number) == 12

    extra = simulator.simulate("ean13", "4006381333931", ErrorType.EXTRA_DIGIT, seed=7)
    assert extra.skipped is False
    assert extra.detected is True
    assert extra.detected_by == "length_check"
    assert len(extra.mutated_number) == 14


def test_double_substitution_and_known_undetected_transpositions(simulator: ErrorSimulator):
    # Luhn 09 <-> 90 transposition slips through: build valid Luhn with '09'
    # 090000000000000_ -> check digit: pos from right 15 (0*2=0), 14 (9*1=9) -> sum=9 -> check=1 -> 0900000000000001
    luhn_09 = "0900000000000001"
    res = simulator.simulate("luhn", luhn_09, ErrorType.ADJACENT_TRANSPOSITION, position=0)
    assert res.skipped is False
    assert res.mutated_number == "9000000000000001"
    assert res.detected is False
    assert res.detected_by is None

    # Double substitution runs and sets 2 positions
    dbl = simulator.simulate("luhn", "79927398713", ErrorType.DOUBLE_SUBSTITUTION, seed=10)
    assert dbl.skipped is False
    assert len(dbl.positions_affected) == 2
    assert dbl.mutated_number != "79927398713"
    assert isinstance(dbl.detected, bool)
