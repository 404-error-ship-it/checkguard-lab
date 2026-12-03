"""Input validation and structured check-digit verification pipeline."""

from dataclasses import dataclass, field
from typing import List, Optional

from app.algorithms.base import CalculationStep, CheckDigitAlgorithm
from app.algorithms.registry import AlgorithmRegistry, default_registry
from app.config import get_settings
from app.exceptions import InvalidInputError


@dataclass(frozen=True)
class ValidationResult:
    """Structured validation outcome distinguishing format, length, and check-digit checks."""

    is_valid: bool
    algorithm: str
    length: int
    detected_by: Optional[str]
    error_code: Optional[str]
    error_message: Optional[str]
    actual_check_digit: Optional[str] = None
    expected_check_digit: Optional[str] = None
    total_sum: Optional[int] = None
    remainder: Optional[int] = None
    steps: List[CalculationStep] = field(default_factory=list)
    explanation: str = ""


@dataclass(frozen=True)
class ComputeCheckDigitResult:
    """Structured result for check-digit calculation from a payload."""

    algorithm: str
    payload_length: int
    check_digit: str
    complete_number: str
    total_sum: int
    steps: List[CalculationStep] = field(default_factory=list)
    explanation: str = ""


class NumberValidator:
    """Validates candidate strings and computes check digits without losing leading zeros."""

    def __init__(self, registry: AlgorithmRegistry = default_registry) -> None:
        self._registry = registry
        self._settings = get_settings()

    def _check_basic_format(self, raw: object) -> Optional[tuple[str, str]]:
        if not isinstance(raw, str):
            return ("invalid_type", "Input must be a string.")
        if raw == "":
            return ("empty_input", "Input must not be empty.")
        if any(ch.isspace() for ch in raw):
            return ("whitespace_input", "Input must not contain whitespace.")
        if len(raw) > self._settings.max_input_length:
            return (
                "too_long",
                f"Input length ({len(raw)}) exceeds maximum allowed ({self._settings.max_input_length}).",
            )
        if not raw.isascii() or not raw.isdigit():
            return ("non_numeric", "Input must contain ASCII digits (0-9) only.")
        return None

    def _check_length(self, number: str, algo: CheckDigitAlgorithm) -> Optional[str]:
        n = len(number)
        if algo.fixed_length is not None and n != algo.fixed_length:
            return f"{algo.name} requires exactly {algo.fixed_length} digits (got {n})."
        if n < algo.min_length:
            return f"{algo.name} requires at least {algo.min_length} digits (got {n})."
        if algo.max_length is not None and n > algo.max_length:
            return f"{algo.name} accepts at most {algo.max_length} digits (got {n})."
        return None

    def validate(self, algorithm_key: str, number: str) -> ValidationResult:
        """Validate a number string against the specified algorithm."""
        algo = self._registry.get(algorithm_key)
        length = len(number) if isinstance(number, str) else 0

        format_err = self._check_basic_format(number)
        if format_err is not None:
            code, msg = format_err
            return ValidationResult(
                is_valid=False,
                algorithm=algo.key,
                length=length,
                detected_by=code,
                error_code=code,
                error_message=msg,
                explanation=msg,
            )

        length_err = self._check_length(number, algo)
        if length_err is not None:
            return ValidationResult(
                is_valid=False,
                algorithm=algo.key,
                length=length,
                detected_by="length_check",
                error_code="invalid_length",
                error_message=length_err,
                explanation=length_err,
            )

        evaluation = algo.validate_digits(number)
        if evaluation.is_valid:
            return ValidationResult(
                is_valid=True,
                algorithm=algo.key,
                length=length,
                detected_by=None,
                error_code=None,
                error_message=None,
                actual_check_digit=evaluation.actual_check_digit,
                expected_check_digit=evaluation.expected_check_digit,
                total_sum=evaluation.total_sum,
                remainder=evaluation.remainder,
                steps=evaluation.steps,
                explanation=evaluation.explanation,
            )

        return ValidationResult(
            is_valid=False,
            algorithm=algo.key,
            length=length,
            detected_by="check_digit",
            error_code="check_digit_mismatch",
            error_message=(
                f"Check digit mismatch: got '{evaluation.actual_check_digit}', "
                f"expected '{evaluation.expected_check_digit}'."
            ),
            actual_check_digit=evaluation.actual_check_digit,
            expected_check_digit=evaluation.expected_check_digit,
            total_sum=evaluation.total_sum,
            remainder=evaluation.remainder,
            steps=evaluation.steps,
            explanation=evaluation.explanation,
        )

    def compute_check_digit(self, algorithm_key: str, payload: str) -> ComputeCheckDigitResult:
        """Compute check digit for a payload string (digits without check digit)."""
        algo = self._registry.get(algorithm_key)
        format_err = self._check_basic_format(payload)
        if format_err is not None:
            code, msg = format_err
            raise InvalidInputError(msg, code=code)

        expected_payload_len = (algo.fixed_length - 1) if algo.fixed_length is not None else None
        if expected_payload_len is not None and len(payload) != expected_payload_len:
            raise InvalidInputError(
                f"{algo.name} payload must be exactly {expected_payload_len} digits (got {len(payload)}).",
                code="invalid_length",
            )
        if len(payload) < algo.min_length - 1:
            raise InvalidInputError(
                f"{algo.name} payload must be at least {algo.min_length - 1} digit(s).",
                code="invalid_length",
            )
        if algo.max_length is not None and len(payload) > algo.max_length - 1:
            raise InvalidInputError(
                f"{algo.name} payload must be at most {algo.max_length - 1} digits.",
                code="invalid_length",
            )

        evaluation = algo.compute_check_digit(payload)
        return ComputeCheckDigitResult(
            algorithm=algo.key,
            payload_length=len(payload),
            check_digit=evaluation.expected_check_digit,
            complete_number=payload + evaluation.expected_check_digit,
            total_sum=evaluation.total_sum,
            steps=evaluation.steps,
            explanation=evaluation.explanation,
        )
