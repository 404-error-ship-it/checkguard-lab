"""Tests for Luhn check-digit algorithm."""

import pytest

from app.algorithms.luhn import LuhnAlgorithm
from app.validators.validator import NumberValidator


@pytest.fixture
def validator() -> NumberValidator:
    return NumberValidator()


def test_luhn_known_valid_vectors(validator: NumberValidator):
    for number in ["79927398713", "4111111111111111"]:
        res = validator.validate("luhn", number)
        assert res.is_valid is True
        assert res.detected_by is None
        assert res.remainder == 0
        assert len(res.steps) == len(number)


def test_luhn_known_invalid_vector(validator: NumberValidator):
    res = validator.validate("luhn", "4111111111111112")
    assert res.is_valid is False
    assert res.detected_by == "check_digit"
    assert res.actual_check_digit == "2"
    assert res.expected_check_digit == "1"


def test_luhn_compute_check_digit(validator: NumberValidator):
    res = validator.compute_check_digit("luhn", "7992739871")
    assert res.check_digit == "3"
    assert res.complete_number == "79927398713"
    assert len(res.steps) == 10


def test_luhn_doubles_from_right_not_left(validator: NumberValidator):
    # Odd-length payload vs even-length payload:
    # For "10", rightmost payload digit '0' is doubled -> 0, '1' x 1 = 1 -> check = 9 -> "109"
    # If mistakenly doubled from left, '1' would be doubled -> 2 -> check = 8 -> "108".
    res = validator.compute_check_digit("luhn", "10")
    assert res.check_digit == "9"
    assert validator.validate("luhn", "109").is_valid is True
    assert validator.validate("luhn", "108").is_valid is False


def test_luhn_leading_zeros_preserved(validator: NumberValidator):
    # Leading zero must NOT be stripped via int() conversion.
    # Payload "0000000001" (len 10): rightmost '1' doubled = 2, check = 8 -> "00000000018"
    computed = validator.compute_check_digit("luhn", "0000000001")
    assert computed.complete_number == "00000000018"
    res = validator.validate("luhn", "00000000018")
    assert res.is_valid is True
    assert res.length == 11

    # Also test leading zeros with 0000000000
    assert validator.validate("luhn", "0000").is_valid is True


def test_luhn_09_90_transposition_behavior():
    algo = LuhnAlgorithm()
    # 79927398713 -> verify 0/9 adjacent pair slip
    # Payload with 09: "09" -> right-to-left: '9' doubled=18->9, '0'*1=0 -> sum=9 -> check=1 -> "091"
    # Swap 0 and 9 -> "901": '0' doubled=0, '9'*1=9 -> sum=9, check=1 -> STILL VALID!
    assert algo.validate_digits("091").is_valid is True
    assert algo.validate_digits("901").is_valid is True
