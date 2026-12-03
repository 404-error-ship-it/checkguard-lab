"""Isolated, reproducible synthetic valid identifier generator."""

import random
from typing import List, Optional

from app.algorithms.registry import AlgorithmRegistry, default_registry
from app.config import get_settings
from app.exceptions import InvalidInputError
from app.validators.validator import NumberValidator


class NumberGenerator:
    """Generates synthetically valid check-digit numbers using an isolated RNG."""

    def __init__(
        self,
        registry: AlgorithmRegistry = default_registry,
        validator: Optional[NumberValidator] = None,
    ) -> None:
        self._registry = registry
        self._validator = validator or NumberValidator(registry=registry)
        self._settings = get_settings()

    def _resolve_length(self, algorithm_key: str, length: Optional[int]) -> int:
        algo = self._registry.get(algorithm_key)
        resolved = algo.default_length if length is None else length

        if not isinstance(resolved, int) or isinstance(resolved, bool):
            raise InvalidInputError("Length must be an integer.", code="invalid_length")
        if resolved < 2:
            raise InvalidInputError(
                f"Length must be at least 2 (got {resolved}).",
                code="invalid_length",
            )
        if algo.fixed_length is not None and resolved != algo.fixed_length:
            raise InvalidInputError(
                f"{algo.name} requires fixed length {algo.fixed_length} (got {resolved}).",
                code="invalid_length",
            )
        if resolved < algo.min_length or (algo.max_length is not None and resolved > algo.max_length):
            raise InvalidInputError(
                f"{algo.name} length must be between {algo.min_length} and {algo.max_length} (got {resolved}).",
                code="invalid_length",
            )
        return resolved

    def generate(
        self,
        algorithm_key: str,
        count: int = 10,
        length: Optional[int] = None,
        seed: Optional[int] = None,
        verify: bool = True,
    ) -> List[str]:
        """Generate `count` valid numbers for `algorithm_key` with an isolated RNG."""
        algo = self._registry.get(algorithm_key)
        resolved_length = self._resolve_length(algo.key, length)

        if not isinstance(count, int) or isinstance(count, bool) or count < 1:
            raise InvalidInputError(
                f"Count must be at least 1 (got {count}).",
                code="invalid_count",
            )
        if count > self._settings.max_bulk_count:
            raise InvalidInputError(
                f"Count ({count}) exceeds maximum allowed ({self._settings.max_bulk_count}).",
                code="count_limit_exceeded",
            )

        rng = random.Random(seed)
        payload_len = resolved_length - 1
        results: List[str] = []

        for _ in range(count):
            # Allow leading zeros so generated numbers exercise full digit space.
            payload = "".join(str(rng.randint(0, 9)) for _ in range(payload_len))
            evaluation = algo.compute_check_digit(payload)
            candidate = payload + evaluation.expected_check_digit
            if verify:
                check = self._validator.validate(algo.key, candidate)
                if not check.is_valid:
                    raise RuntimeError(
                        f"Generated number failed self-validation for algorithm '{algo.key}'."
                    )
            results.append(candidate)

        return results
