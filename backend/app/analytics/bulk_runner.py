"""Bulk random experiment runner and exhaustive error-enumeration engine."""

import random
from dataclasses import dataclass, field
from typing import Dict, List, Optional, Sequence

from app.algorithms.registry import AlgorithmRegistry, default_registry
from app.analytics.statistics import (
    ErrorTypeStatistics,
    aggregate_simulation_results,
    summarize_overall,
)
from app.config import get_settings
from app.exceptions import InvalidInputError
from app.generators.number_generator import NumberGenerator
from app.simulator.error_simulator import ErrorSimulator
from app.simulator.models import (
    DEFAULT_BULK_ERROR_TYPES,
    ErrorType,
    SimulationResult,
    resolve_error_type,
)
from app.validators.validator import NumberValidator


@dataclass(frozen=True)
class UndetectedCase:
    """Describes an undetected error case from an exhaustive run (digit-pair pattern, positions)."""

    error_type: str
    positions: List[int]
    original_digits: str
    mutated_digits: str
    reason: str


@dataclass(frozen=True)
class ExhaustiveResult:
    """Complete result of enumerating all single-substitutions and adjacent transpositions."""

    algorithm: str
    number_length: int
    single_substitution_stats: ErrorTypeStatistics
    adjacent_transposition_stats: ErrorTypeStatistics
    undetected_transpositions: List[UndetectedCase] = field(default_factory=list)
    undetected_substitutions: List[UndetectedCase] = field(default_factory=list)

    def to_dict(self) -> Dict[str, object]:
        return {
            "algorithm": self.algorithm,
            "number_length": self.number_length,
            "single_substitution": self.single_substitution_stats.to_dict(),
            "adjacent_transposition": self.adjacent_transposition_stats.to_dict(),
            "undetected_transpositions": [
                {
                    "error_type": u.error_type,
                    "positions": u.positions,
                    "original_digits": u.original_digits,
                    "mutated_digits": u.mutated_digits,
                    "reason": u.reason,
                }
                for u in self.undetected_transpositions
            ],
            "undetected_substitutions": [
                {
                    "error_type": u.error_type,
                    "positions": u.positions,
                    "original_digits": u.original_digits,
                    "mutated_digits": u.mutated_digits,
                    "reason": u.reason,
                }
                for u in self.undetected_substitutions
            ],
        }


@dataclass(frozen=True)
class BulkExperimentResult:
    """Structured outcome of a reproducible seeded bulk simulation experiment."""

    algorithm: str
    seed: int
    sample_count: int
    number_length: int
    error_types: List[str]
    per_error_type: List[ErrorTypeStatistics]
    overall: Dict[str, object]
    sample_digest: str  # Non-identifying summary fingerprint for reproducibility checks

    def to_dict(self) -> Dict[str, object]:
        return {
            "algorithm": self.algorithm,
            "seed": self.seed,
            "sample_count": self.sample_count,
            "number_length": self.number_length,
            "error_types": self.error_types,
            "per_error_type": [s.to_dict() for s in self.per_error_type],
            "overall": self.overall,
            "sample_digest": self.sample_digest,
        }


class ExperimentEngine:
    """Runs reproducible bulk experiments and exhaustive error enumerations."""

    def __init__(
        self,
        registry: AlgorithmRegistry = default_registry,
        validator: Optional[NumberValidator] = None,
        generator: Optional[NumberGenerator] = None,
        simulator: Optional[ErrorSimulator] = None,
    ) -> None:
        self._registry = registry
        self._validator = validator or NumberValidator(registry=registry)
        self._generator = generator or NumberGenerator(registry=registry, validator=self._validator)
        self._simulator = simulator or ErrorSimulator(validator=self._validator)
        self._settings = get_settings()

    def run_exhaustive(self, algorithm_key: str, number: str) -> ExhaustiveResult:
        """Enumerate every possible single substitution and adjacent transposition on `number`."""
        orig = self._validator.validate(algorithm_key, number)
        if not orig.is_valid:
            raise InvalidInputError(
                f"Original number is invalid for '{orig.algorithm}': {orig.error_message}",
                code="invalid_original_number",
                details={"detected_by": orig.detected_by},
            )

        algo = orig.algorithm
        n = len(number)

        # 1. Exhaustive single substitutions: n * 9 variants
        sub_results: List[SimulationResult] = []
        undetected_subs: List[UndetectedCase] = []
        for pos in range(n):
            for digit in "0123456789":
                if digit == number[pos]:
                    continue
                res = self._simulator.simulate(
                    algo,
                    number,
                    ErrorType.SINGLE_SUBSTITUTION,
                    position=pos,
                    replacement_digit=digit,
                )
                sub_results.append(res)
                if not res.skipped and not res.detected:
                    undetected_subs.append(
                        UndetectedCase(
                            error_type=ErrorType.SINGLE_SUBSTITUTION.value,
                            positions=[pos],
                            original_digits=number[pos],
                            mutated_digits=digit,
                            reason=res.explanation,
                        )
                    )

        # 2. Exhaustive adjacent transpositions: (n - 1) pairs (equal pairs recorded as skipped no-ops)
        trans_results: List[SimulationResult] = []
        undetected_trans: List[UndetectedCase] = []
        for pos in range(n - 1):
            res = self._simulator.simulate(
                algo,
                number,
                ErrorType.ADJACENT_TRANSPOSITION,
                position=pos,
            )
            trans_results.append(res)
            if not res.skipped and not res.detected:
                pair = number[pos : pos + 2]
                swapped = pair[1] + pair[0]
                undetected_trans.append(
                    UndetectedCase(
                        error_type=ErrorType.ADJACENT_TRANSPOSITION.value,
                        positions=[pos, pos + 1],
                        original_digits=pair,
                        mutated_digits=swapped,
                        reason=res.explanation,
                    )
                )

        sub_stats = aggregate_simulation_results(
            algo, ErrorType.SINGLE_SUBSTITUTION.value, sub_results
        )
        trans_stats = aggregate_simulation_results(
            algo, ErrorType.ADJACENT_TRANSPOSITION.value, trans_results
        )
        return ExhaustiveResult(
            algorithm=algo,
            number_length=n,
            single_substitution_stats=sub_stats,
            adjacent_transposition_stats=trans_stats,
            undetected_transpositions=undetected_trans,
            undetected_substitutions=undetected_subs,
        )

    def run_bulk(
        self,
        algorithm_key: str,
        sample_count: int = 500,
        length: Optional[int] = None,
        error_types: Optional[Sequence[ErrorType | str]] = None,
        seed: int = 42,
    ) -> BulkExperimentResult:
        """Run a seeded, reproducible bulk simulation experiment across error types."""
        algo = self._registry.get(algorithm_key)

        if error_types is None or len(error_types) == 0:
            resolved_types = list(DEFAULT_BULK_ERROR_TYPES)
        else:
            resolved_types = []
            for et in error_types:
                try:
                    parsed = resolve_error_type(et)
                except ValueError as exc:
                    raise InvalidInputError(
                        f"Unsupported error_type '{et}'.",
                        code="invalid_error_type",
                    ) from exc
                if parsed not in resolved_types:
                    resolved_types.append(parsed)

        total_trials = sample_count * len(resolved_types)
        if total_trials > self._settings.max_batch_trials:
            raise InvalidInputError(
                f"Total trials ({total_trials}) exceeds limit ({self._settings.max_batch_trials}).",
                code="trial_limit_exceeded",
            )

        # Generate synthetic valid numbers with isolated RNG seeded from `seed`
        numbers = self._generator.generate(
            algorithm_key=algo.key,
            count=sample_count,
            length=length,
            seed=seed,
            verify=True,
        )
        resolved_length = len(numbers[0])

        # Isolated mutation RNG derived deterministically from `seed`
        mutation_rng = random.Random(f"{seed}:{algo.key}:mutations")

        per_type_stats: List[ErrorTypeStatistics] = []
        for et in resolved_types:
            results: List[SimulationResult] = []
            for num in numbers:
                res = self._simulator.simulate(
                    algo.key,
                    num,
                    et,
                    rng=mutation_rng,
                )
                results.append(res)
            per_type_stats.append(
                aggregate_simulation_results(algo.key, et.value, results)
            )

        overall = summarize_overall(per_type_stats)
        # Non-reversible hash digest of generated sample count/length/seed for exact reproducibility tests
        import hashlib

        digest_src = "|".join(numbers).encode("utf-8")
        sample_digest = hashlib.sha256(digest_src).hexdigest()[:16]

        return BulkExperimentResult(
            algorithm=algo.key,
            seed=seed,
            sample_count=sample_count,
            number_length=resolved_length,
            error_types=[et.value for et in resolved_types],
            per_error_type=per_type_stats,
            overall=overall,
            sample_digest=sample_digest,
        )
