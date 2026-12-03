"""Tests for structured input validation and error reporting."""

import pytest

from app.exceptions import InvalidInputError, UnknownAlgorithmError
from app.validators.validator import NumberValidator


@pytest.fixture
def validator() -> NumberValidator:
    return NumberValidator()


@pytest.mark.parametrize(
    "bad_input,expected_code",
    [
        ("", "empty_input"),
        ("   ", "whitespace_input"),
        ("4006381333931 ", "whitespace_input"),
        (" 79927398713", "whitespace_input"),
        ("7992 7398713", "whitespace_input"),
        ("7992739871a", "non_numeric"),
        ("4006-3813-33931", "non_numeric"),
        ("١٢٣٤٥٦٧٨٩٠١٢٣", "non_numeric"),  # non-ASCII digits rejected cleanly
        ("1" * 200, "too_long"),
    ],
)
def test_structured_format_failures(validator: NumberValidator, bad_input: str, expected_code: str):
    res = validator.validate("luhn", bad_input)
    assert res.is_valid is False
    assert res.error_code == expected_code
    assert res.detected_by == expected_code
    assert res.error_message


def test_luhn_single_digit_rejected_by_length_check(validator: NumberValidator):
    res = validator.validate("luhn", "0")
    assert res.is_valid is False
    assert res.detected_by == "length_check"
    assert res.error_code == "invalid_length"


def test_unknown_algorithm_raises_structured_error(validator: NumberValidator):
    with pytest.raises(UnknownAlgorithmError):
        validator.validate("does_not_exist", "123456")


def test_compute_check_digit_rejects_bad_payload(validator: NumberValidator):
    with pytest.raises(InvalidInputError):
        validator.compute_check_digit("ean13", "12345")
    with pytest.raises(InvalidInputError):
        validator.compute_check_digit("luhn", "abc")
