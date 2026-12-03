"""Data models and error type definitions for the error simulation engine."""

from dataclasses import dataclass, field
from enum import Enum
from typing import List, Optional


class ErrorType(str, Enum):
    """Supported human transcription / data-entry error models."""

    SINGLE_SUBSTITUTION = "single_substitution"
    DOUBLE_SUBSTITUTION = "double_substitution"
    ADJACENT_TRANSPOSITION = "adjacent_transposition"
    NON_ADJACENT_TRANSPOSITION = "non_adjacent_transposition"
    MISSING_DIGIT = "missing_digit"
    EXTRA_DIGIT = "extra_digit"


DEFAULT_BULK_ERROR_TYPES = (
    ErrorType.SINGLE_SUBSTITUTION,
    ErrorType.DOUBLE_SUBSTITUTION,
    ErrorType.ADJACENT_TRANSPOSITION,
    ErrorType.MISSING_DIGIT,
    ErrorType.EXTRA_DIGIT,
)

ALL_ERROR_CATEGORIES = (
    ErrorType.SINGLE_SUBSTITUTION,
    ErrorType.ADJACENT_TRANSPOSITION,
    ErrorType.NON_ADJACENT_TRANSPOSITION,
    ErrorType.DOUBLE_SUBSTITUTION,
    ErrorType.MISSING_DIGIT,
    ErrorType.EXTRA_DIGIT,
)

ERROR_CATEGORY_ALIASES = {
    "multiple_substitution": ErrorType.DOUBLE_SUBSTITUTION,
    "multiple_digit_substitution": ErrorType.DOUBLE_SUBSTITUTION,
}


def resolve_error_type(value: "ErrorType | str") -> ErrorType:
    """Resolve an ErrorType enum or canonical/aliased category name."""
    if isinstance(value, ErrorType):
        return value
    normalized = value.strip().lower()
    if normalized in ERROR_CATEGORY_ALIASES:
        return ERROR_CATEGORY_ALIASES[normalized]
    return ErrorType(normalized)


@dataclass(frozen=True)
class SimulationResult:
    """Outcome of injecting one error into a valid check-digit number."""

    algorithm: str
    error_type: ErrorType
    original_number: str
    mutated_number: str
    skipped: bool
    skip_reason: Optional[str]
    detected: Optional[bool]  # None when skipped
    detected_by: Optional[str]  # None when undetected or skipped; e.g. "check_digit", "length_check"
    positions_affected: List[int] = field(default_factory=list)
    change_summary: str = ""
    explanation: str = ""
