"""Abstract base classes and data structures for check-digit algorithms."""

from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import List, Optional


@dataclass(frozen=True)
class CalculationStep:
    """One step in a check-digit calculation or verification trace."""

    position: int
    digit: int
    weight: int
    raw_product: int
    adjusted_value: int
    running_total: int
    note: str


@dataclass(frozen=True)
class AlgorithmEvaluation:
    """Output produced by an algorithm's check-digit computation or validation."""

    is_valid: bool
    actual_check_digit: str
    expected_check_digit: str
    total_sum: int
    modulus: int
    remainder: int
    steps: List[CalculationStep] = field(default_factory=list)
    explanation: str = ""


class CheckDigitAlgorithm(ABC):
    """Base interface implemented by all check-digit algorithms."""

    key: str
    name: str
    version: str = "1.0.0"
    description: str
    min_length: int
    max_length: Optional[int]
    fixed_length: Optional[int]
    default_length: int
    known_weaknesses: List[str]

    @abstractmethod
    def compute_check_digit(self, payload: str) -> AlgorithmEvaluation:
        """Compute the check digit and step-by-step trace for a digit payload (without check digit)."""

    @abstractmethod
    def validate_digits(self, number: str) -> AlgorithmEvaluation:
        """Validate a complete digit string (including check digit) of valid length."""
