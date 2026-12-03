"""Tests for EAN-13 check-digit algorithm."""

import pytest

from app.validators.validator import NumberValidator


@pytest.fixture
def validator() -> NumberValidator:
    return NumberValidator()


@pytest.mark.parametrize(
    "number,expected_check",
    [
        ("4006381333931", "1"),
        ("5901234123457", "7"),
        ("9780306406157", "7"),
    ],
)
def test_ean13_known_valid_vectors(validator: NumberValidator, number: str, expected_check: str):
    res = validator.validate("ean13", number)
    assert res.is_valid is True
    assert res.actual_check_digit == expected_check
    assert res.expected_check_digit == expected_check
    assert res.detected_by is None
    assert len(res.steps) == 13


def test_ean13_known_invalid_vector(validator: NumberValidator):
    res = validator.validate("ean13", "4006381333932")
    assert res.is_valid is False
    assert res.detected_by == "check_digit"
    assert res.actual_check_digit == "2"
    assert res.expected_check_digit == "1"


def test_ean13_leading_zero_validates_correctly(validator: NumberValidator):
    # 001234567890 -> 0*1+0*3+1*1+2*3+3*1+4*3+5*1+6*3+7*1+8*3+9*1+0*3 = 0+0+1+6+3+12+5+18+7+24+9+0 = 85 -> check = 5
    computed = validator.compute_check_digit("ean13", "001234567890")
    assert computed.check_digit == "5"
    assert computed.complete_number == "0012345678905"
    res = validator.validate("ean13", "0012345678905")
    assert res.is_valid is True
    assert res.length == 13


def test_ean13_wrong_length_detected_by_length_check(validator: NumberValidator):
    short_res = validator.validate("ean13", "400638133393")
    assert short_res.is_valid is False
    assert short_res.detected_by == "length_check"
    assert short_res.error_code == "invalid_length"

    long_res = validator.validate("ean13", "40063813339310")
    assert long_res.is_valid is False
    assert long_res.detected_by == "length_check"
    assert long_res.error_code == "invalid_length"
