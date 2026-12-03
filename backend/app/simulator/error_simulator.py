"""Error simulation engine backed by the real NumberValidator."""

import random
from typing import Callable, Dict, List, Optional

from app.exceptions import InvalidInputError
from app.simulator.models import ErrorType, SimulationResult, resolve_error_type
from app.validators.validator import NumberValidator

_DIGITS = "0123456789"


class ErrorSimulator:
    """Applies controlled transcription errors and checks detection with the real validator."""

    def __init__(self, validator: Optional[NumberValidator] = None) -> None:
        self._validator = validator or NumberValidator()
        self._handlers: Dict[
            ErrorType,
            Callable[
                [str, random.Random, Optional[int], Optional[str]],
                tuple[str, bool, Optional[str], List[int], str],
            ],
        ] = {
            ErrorType.SINGLE_SUBSTITUTION: self._apply_single_substitution,
            ErrorType.DOUBLE_SUBSTITUTION: self._apply_double_substitution,
            ErrorType.ADJACENT_TRANSPOSITION: self._apply_adjacent_transposition,
            ErrorType.NON_ADJACENT_TRANSPOSITION: self._apply_non_adjacent_transposition,
            ErrorType.MISSING_DIGIT: self._apply_missing_digit,
            ErrorType.EXTRA_DIGIT: self._apply_extra_digit,
        }

    def simulate(
        self,
        algorithm_key: str,
        original_number: str,
        error_type: ErrorType | str,
        seed: Optional[int] = None,
        position: Optional[int] = None,
        replacement_digit: Optional[str] = None,
        rng: Optional[random.Random] = None,
    ) -> SimulationResult:
        """Validate `original_number`, inject `error_type`, and validate the mutated result."""
        try:
            err_enum = resolve_error_type(error_type)
        except ValueError as exc:
            raise InvalidInputError(
                f"Unsupported error_type '{error_type}'.",
                code="invalid_error_type",
                details={"valid_error_types": [e.value for e in ErrorType]},
            ) from exc

        orig_check = self._validator.validate(algorithm_key, original_number)
        if not orig_check.is_valid:
            raise InvalidInputError(
                f"Original number must be valid for '{orig_check.algorithm}': {orig_check.error_message}",
                code="invalid_original_number",
                details={"detected_by": orig_check.detected_by},
            )

        if replacement_digit is not None and (
            not isinstance(replacement_digit, str)
            or len(replacement_digit) != 1
            or replacement_digit not in _DIGITS
        ):
            raise InvalidInputError(
                "replacement_digit must be a single ASCII digit '0'-'9'.",
                code="invalid_replacement_digit",
            )

        local_rng = rng if rng is not None else random.Random(seed)
        handler = self._handlers[err_enum]
        mutated, skipped, skip_reason, positions, change_summary = handler(
            original_number, local_rng, position, replacement_digit
        )

        if skipped:
            return SimulationResult(
                algorithm=orig_check.algorithm,
                error_type=err_enum,
                original_number=original_number,
                mutated_number=original_number,
                skipped=True,
                skip_reason=skip_reason,
                detected=None,
                detected_by=None,
                positions_affected=positions,
                change_summary=change_summary,
                explanation=skip_reason or "Simulation skipped as a no-op.",
            )

        mutated_check = self._validator.validate(orig_check.algorithm, mutated)
        detected = not mutated_check.is_valid
        detected_by = mutated_check.detected_by

        if detected:
            explanation = (
                f"{change_summary}. Detected by {detected_by}: {mutated_check.explanation}"
            )
        else:
            explanation = (
                f"{change_summary}. SLIPPED THROUGH (not detected by {orig_check.algorithm}): "
                f"{mutated_check.explanation}"
            )

        return SimulationResult(
            algorithm=orig_check.algorithm,
            error_type=err_enum,
            original_number=original_number,
            mutated_number=mutated,
            skipped=False,
            skip_reason=None,
            detected=detected,
            detected_by=detected_by,
            positions_affected=positions,
            change_summary=change_summary,
            explanation=explanation,
        )

    def _validate_position(self, position: int, max_exclusive: int, label: str = "position") -> None:
        if not isinstance(position, int) or isinstance(position, bool):
            raise InvalidInputError(f"{label} must be an integer.", code="invalid_position")
        if position < 0 or position >= max_exclusive:
            raise InvalidInputError(
                f"{label} {position} out of range [0, {max_exclusive - 1}].",
                code="invalid_position",
            )

    def _apply_single_substitution(
        self,
        number: str,
        rng: random.Random,
        position: Optional[int],
        replacement_digit: Optional[str],
    ) -> tuple[str, bool, Optional[str], List[int], str]:
        pos = rng.randrange(len(number)) if position is None else position
        self._validate_position(pos, len(number))

        old_digit = number[pos]
        if replacement_digit is not None:
            if replacement_digit == old_digit:
                return (
                    number,
                    True,
                    f"Substitution at position {pos} replaced '{old_digit}' with identical '{replacement_digit}' (no-op).",
                    [pos],
                    f"No-op substitution at pos {pos}",
                )
            new_digit = replacement_digit
        else:
            choices = [d for d in _DIGITS if d != old_digit]
            new_digit = rng.choice(choices)

        mutated = number[:pos] + new_digit + number[pos + 1 :]
        return (
            mutated,
            False,
            None,
            [pos],
            f"Single substitution at position {pos}: '{old_digit}' -> '{new_digit}'",
        )

    def _apply_double_substitution(
        self,
        number: str,
        rng: random.Random,
        position: Optional[int],
        _replacement_digit: Optional[str],
    ) -> tuple[str, bool, Optional[str], List[int], str]:
        if len(number) < 2:
            return (
                number,
                True,
                "Double substitution requires at least 2 digits.",
                [],
                "Skipped double substitution (length < 2)",
            )

        if position is not None:
            self._validate_position(position, len(number))
            remaining = [i for i in range(len(number)) if i != position]
            pos2 = rng.choice(remaining)
            pos1, pos2 = sorted([position, pos2])
        else:
            pos1, pos2 = sorted(rng.sample(range(len(number)), 2))

        chars = list(number)
        old1, old2 = chars[pos1], chars[pos2]
        new1 = rng.choice([d for d in _DIGITS if d != old1])
        new2 = rng.choice([d for d in _DIGITS if d != old2])
        chars[pos1] = new1
        chars[pos2] = new2
        mutated = "".join(chars)
        return (
            mutated,
            False,
            None,
            [pos1, pos2],
            f"Double substitution at positions {pos1} ('{old1}'->'{new1}') and {pos2} ('{old2}'->'{new2}')",
        )

    def _apply_adjacent_transposition(
        self,
        number: str,
        rng: random.Random,
        position: Optional[int],
        _replacement_digit: Optional[str],
    ) -> tuple[str, bool, Optional[str], List[int], str]:
        n = len(number)
        if n < 2:
            return (
                number,
                True,
                "Adjacent transposition requires at least 2 digits.",
                [],
                "Skipped adjacent transposition (length < 2)",
            )

        if position is not None:
            self._validate_position(position, n - 1)
            pos = position
            if number[pos] == number[pos + 1]:
                return (
                    number,
                    True,
                    f"Swapping identical adjacent digits '{number[pos]}' at positions {pos} and {pos + 1} is a no-op and was skipped.",
                    [pos, pos + 1],
                    f"No-op swap at positions {pos},{pos + 1}",
                )
        else:
            non_equal_positions = [i for i in range(n - 1) if number[i] != number[i + 1]]
            if not non_equal_positions:
                return (
                    number,
                    True,
                    "All adjacent digits in the number are identical; transposition is a no-op and was skipped.",
                    [],
                    "No-op swap (all digits identical)",
                )
            pos = rng.choice(non_equal_positions)

        chars = list(number)
        d1, d2 = chars[pos], chars[pos + 1]
        chars[pos], chars[pos + 1] = d2, d1
        mutated = "".join(chars)
        return (
            mutated,
            False,
            None,
            [pos, pos + 1],
            f"Adjacent transposition at positions {pos}-{pos + 1}: '{d1}{d2}' -> '{d2}{d1}'",
        )

    def _apply_non_adjacent_transposition(
        self,
        number: str,
        rng: random.Random,
        position: Optional[int],
        _replacement_digit: Optional[str],
    ) -> tuple[str, bool, Optional[str], List[int], str]:
        n = len(number)
        if n < 3:
            return (
                number,
                True,
                "Non-adjacent transposition requires at least 3 digits.",
                [],
                "Skipped non-adjacent transposition (length < 3)",
            )

        if position is not None:
            self._validate_position(position, n)
            candidates = [
                (min(position, j), max(position, j))
                for j in range(n)
                if abs(j - position) >= 2 and number[j] != number[position]
            ]
            if not candidates:
                return (
                    number,
                    True,
                    f"No unequal non-adjacent digit exists to swap with position {position} (no-op).",
                    [position],
                    f"No-op non-adjacent swap for position {position}",
                )
            pos1, pos2 = rng.choice(candidates)
        else:
            candidates = [
                (i, j)
                for i in range(n)
                for j in range(i + 2, n)
                if number[i] != number[j]
            ]
            if not candidates:
                return (
                    number,
                    True,
                    "No unequal non-adjacent digit pairs exist in the number (no-op).",
                    [],
                    "No-op non-adjacent swap (all non-adjacent pairs identical)",
                )
            pos1, pos2 = rng.choice(candidates)

        chars = list(number)
        d1, d2 = chars[pos1], chars[pos2]
        chars[pos1], chars[pos2] = d2, d1
        mutated = "".join(chars)
        return (
            mutated,
            False,
            None,
            [pos1, pos2],
            f"Non-adjacent transposition at positions {pos1},{pos2}: '{d1}..{d2}' -> '{d2}..{d1}'",
        )

    def _apply_missing_digit(
        self,
        number: str,
        rng: random.Random,
        position: Optional[int],
        _replacement_digit: Optional[str],
    ) -> tuple[str, bool, Optional[str], List[int], str]:
        pos = rng.randrange(len(number)) if position is None else position
        self._validate_position(pos, len(number))
        removed = number[pos]
        mutated = number[:pos] + number[pos + 1 :]
        return (
            mutated,
            False,
            None,
            [pos],
            f"Missing digit (omitted '{removed}' at position {pos}, length {len(number)} -> {len(mutated)})",
        )

    def _apply_extra_digit(
        self,
        number: str,
        rng: random.Random,
        position: Optional[int],
        replacement_digit: Optional[str],
    ) -> tuple[str, bool, Optional[str], List[int], str]:
        if position is not None:
            self._validate_position(position, len(number) + 1)
            pos = position
        else:
            pos = rng.randrange(len(number) + 1)

        inserted = replacement_digit if replacement_digit is not None else rng.choice(_DIGITS)
        mutated = number[:pos] + inserted + number[pos:]
        return (
            mutated,
            False,
            None,
            [pos],
            f"Extra digit (inserted '{inserted}' at position {pos}, length {len(number)} -> {len(mutated)})",
        )
