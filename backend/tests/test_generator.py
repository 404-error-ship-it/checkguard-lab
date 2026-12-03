"""Tests for synthetic valid number generator."""

import pytest

from app.exceptions import InvalidInputError, UnknownAlgorithmError
from app.generators.number_generator import NumberGenerator
from app.validators.validator import NumberValidator


@pytest.fixture
def generator() -> NumberGenerator:
    return NumberGenerator()


@pytest.fixture
def validator() -> NumberValidator:
    return NumberValidator()


def test_same_seed_gives_identical_output(generator: NumberGenerator):
    first = generator.generate("luhn", count=25, length=16, seed=42)
    second = generator.generate("luhn", count=25, length=16, seed=42)
    assert first == second


def test_different_seeds_differ(generator: NumberGenerator):
    first = generator.generate("ean13", count=20, seed=101)
    second = generator.generate("ean13", count=20, seed=202)
    assert first != second


def test_rejects_invalid_parameters(generator: NumberGenerator):
    with pytest.raises(InvalidInputError):
        generator.generate("luhn", count=5, length=1)
    with pytest.raises(InvalidInputError):
        generator.generate("luhn", count=0, length=16)
    with pytest.raises(InvalidInputError):
        generator.generate("luhn", count=20001, length=16)
    with pytest.raises(InvalidInputError):
        generator.generate("ean13", count=5, length=12)
    with pytest.raises(UnknownAlgorithmError):
        generator.generate("unknown_algo", count=5)


def test_generate_10000_numbers_per_algorithm_all_valid(
    generator: NumberGenerator, validator: NumberValidator
):
    for algo_key, length in [("luhn", 16), ("ean13", 13)]:
        numbers = generator.generate(algo_key, count=10000, length=length, seed=12345, verify=False)
        assert len(numbers) == 10000
        assert any(n.startswith("0") for n in numbers)
        for num in numbers:
            assert len(num) == length
            assert validator.validate(algo_key, num).is_valid is True
