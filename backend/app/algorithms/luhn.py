"""Luhn (Mod-10) check-digit algorithm implementation."""

from typing import List

from app.algorithms.base import AlgorithmEvaluation, CalculationStep, CheckDigitAlgorithm


class LuhnAlgorithm(CheckDigitAlgorithm):
    """Luhn / Mod-10 algorithm used in payment cards, IMEI, and national IDs."""

    key = "luhn"
    name = "Luhn (Mod 10)"
    description = (
        "Doubles every second digit starting from the right (excluding the check digit), "
        "subtracts 9 from products >= 10, and checks that the total sum is divisible by 10."
    )
    min_length = 2
    max_length = 64
    fixed_length = None
    default_length = 16
    known_weaknesses = [
        "Fails to detect adjacent transposition of 0 and 9 (09 <-> 90), because both contribute 0 + 9 = 9 and 2*0 + 9 = 9 / 2*9-9 + 0 = 9.",
        "Does not detect twin-digit transpositions across even-spaced gaps (jump transpositions).",
    ]

    @staticmethod
    def _double_and_fold(digit: int) -> int:
        doubled = digit * 2
        return doubled - 9 if doubled > 9 else doubled

    def compute_check_digit(self, payload: str) -> AlgorithmEvaluation:
        """Compute Luhn check digit for a numeric payload (without check digit)."""
        steps: List[CalculationStep] = []
        running_total = 0
        length = len(payload)

        # Traverse from right to left: the rightmost payload digit will sit immediately
        # to the left of the check digit (offset 1 from right), so it MUST be doubled.
        for offset_from_right, ch in enumerate(reversed(payload)):
            pos_from_left = length - 1 - offset_from_right
            digit = int(ch)
            is_doubled = offset_from_right % 2 == 0
            weight = 2 if is_doubled else 1
            raw_product = digit * weight
            adjusted = self._double_and_fold(digit) if is_doubled else digit
            running_total += adjusted
            note = (
                f"pos {pos_from_left} (from right #{offset_from_right + 2}): "
                f"{digit} x 2 = {raw_product}"
                + (f" -> {raw_product} - 9 = {adjusted}" if raw_product > 9 else "")
                if is_doubled
                else f"pos {pos_from_left} (from right #{offset_from_right + 2}): {digit} x 1 = {adjusted}"
            )
            steps.append(
                CalculationStep(
                    position=pos_from_left,
                    digit=digit,
                    weight=weight,
                    raw_product=raw_product,
                    adjusted_value=adjusted,
                    running_total=running_total,
                    note=note,
                )
            )

        steps.reverse()
        remainder = running_total % 10
        check_digit = str((10 - remainder) % 10)
        explanation = (
            f"Luhn payload sum = {running_total}; remainder mod 10 = {remainder}; "
            f"check digit = (10 - {remainder}) mod 10 = {check_digit}."
        )
        return AlgorithmEvaluation(
            is_valid=True,
            actual_check_digit=check_digit,
            expected_check_digit=check_digit,
            total_sum=running_total + int(check_digit),
            modulus=10,
            remainder=0,
            steps=steps,
            explanation=explanation,
        )

    def validate_digits(self, number: str) -> AlgorithmEvaluation:
        """Validate a complete Luhn digit string (including check digit)."""
        payload = number[:-1]
        actual_check = number[-1]
        payload_eval = self.compute_check_digit(payload)

        # Build full validation trace including the check digit at the rightmost position
        steps: List[CalculationStep] = []
        running_total = 0
        length = len(number)

        for offset_from_right, ch in enumerate(reversed(number)):
            pos_from_left = length - 1 - offset_from_right
            digit = int(ch)
            is_doubled = offset_from_right % 2 == 1
            weight = 2 if is_doubled else 1
            raw_product = digit * weight
            adjusted = self._double_and_fold(digit) if is_doubled else digit
            running_total += adjusted
            if offset_from_right == 0:
                note = f"pos {pos_from_left} (check digit): {digit} x 1 = {adjusted}"
            elif is_doubled:
                note = (
                    f"pos {pos_from_left}: {digit} x 2 = {raw_product}"
                    + (f" -> {raw_product} - 9 = {adjusted}" if raw_product > 9 else "")
                )
            else:
                note = f"pos {pos_from_left}: {digit} x 1 = {adjusted}"
            steps.append(
                CalculationStep(
                    position=pos_from_left,
                    digit=digit,
                    weight=weight,
                    raw_product=raw_product,
                    adjusted_value=adjusted,
                    running_total=running_total,
                    note=note,
                )
            )

        steps.reverse()
        remainder = running_total % 10
        is_valid = remainder == 0
        explanation = (
            f"Luhn sum of {length} digits (doubled from right) = {running_total}; "
            f"{running_total} mod 10 = {remainder} -> "
            + ("VALID." if is_valid else f"INVALID (expected check digit {payload_eval.expected_check_digit}).")
        )
        return AlgorithmEvaluation(
            is_valid=is_valid,
            actual_check_digit=actual_check,
            expected_check_digit=payload_eval.expected_check_digit,
            total_sum=running_total,
            modulus=10,
            remainder=remainder,
            steps=steps,
            explanation=explanation,
        )
