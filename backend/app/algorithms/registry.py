"""Central registry for check-digit algorithms."""

from typing import Dict, List

from app.algorithms.base import CheckDigitAlgorithm
from app.algorithms.ean13 import EAN13Algorithm
from app.algorithms.luhn import LuhnAlgorithm
from app.exceptions import UnknownAlgorithmError


class AlgorithmRegistry:
    """Maps string keys to CheckDigitAlgorithm instances."""

    def __init__(self) -> None:
        self._algorithms: Dict[str, CheckDigitAlgorithm] = {}

    def register(self, algorithm: CheckDigitAlgorithm) -> None:
        self._algorithms[algorithm.key.lower()] = algorithm

    def get(self, key: str) -> CheckDigitAlgorithm:
        normalized = key.strip().lower()
        if normalized not in self._algorithms:
            raise UnknownAlgorithmError(key)
        return self._algorithms[normalized]

    def has(self, key: str) -> bool:
        return key.strip().lower() in self._algorithms

    def list_algorithms(self) -> List[CheckDigitAlgorithm]:
        return list(self._algorithms.values())


def create_default_registry() -> AlgorithmRegistry:
    """Create and populate the default algorithm registry."""
    registry = AlgorithmRegistry()
    registry.register(LuhnAlgorithm())
    registry.register(EAN13Algorithm())
    return registry


default_registry = create_default_registry()
