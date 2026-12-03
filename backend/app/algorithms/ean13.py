"""EAN-13 / ISBN-13 (Mod-10 alternating 1, 3 weights) check-digit algorithm."""

from typing import List

from app.algorithms.base import AlgorithmEvaluation, CalculationStep, CheckDigitAlgorithm


class EAN13Algorithm(CheckDigitAlgorithm):
    """EAN-13 / GTIN-13 / ISBN-13 check-digit standard."""

    key = "ean13"
    name = "EAN-13"
    description = (
        "Applies alternating weights of 1 and 3 from left to right across the 12 data "
        "digits and chooses a 13th check digit so the weighted sum is divisible by 10."
    )
    min_length = 13
    max_length = 13
    fixed_length = 13
    default_length = 13
    known_weaknesses = [
        "Fails to detect adjacent transpositions when the two digits differ by 5 "
        "(0/5, 1/6, 2/7, 3/8, 4/9), because swapping a and b changes the weighted sum by 2(a - b) = ±10 ≡ 0 (mod 10).",
    ]

    def compute_check_digit(self, payload: str) -> AlgorithmEvaluation:
        """Compute EAN-13 check digit for a 12-digit payload."""
        steps: List[CalculationStep] = []
        running_total = 0

        for idx, ch in enumerate(payload):
            digit = int(ch)
            weight = 1 if idx % 2 == 0 else 3
            product = digit * weight
            running_total += product
            steps.append(
                CalculationStep(
                    position=idx,
                    digit=digit,
                    weight=weight,
                    raw_product=product,
                    adjusted_value=product,
                    running_total=running_total,
                    note=f"pos {idx}: {digit} x {weight} = {product}",
                )
            )

        remainder = running_total % 10
        check_digit = str((10 - remainder) % 10)
        explanation = (
            f"EAN-13 weighted sum of 12 payload digits = {running_total}; "
            f"remainder mod 10 = {remainder}; check digit = (10 - {remainder}) mod 10 = {check_digit}."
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
        """Validate a complete 13-digit EAN-13 string."""
        payload = number[:-1]
        actual_check = number[-1]
        payload_eval = self.compute_check_digit(payload)

        check_digit_int = int(actual_check)
        total_sum = payload_eval.total_sum - int(payload_eval.expected_check_digit) + check_digit_int
        remainder = total_sum % 10
        is_valid = remainder == 0

        steps = list(payload_eval.steps) + [
            CalculationStep(
                position=12,
                digit=check_digit_int,
                weight=1,
                raw_product=check_digit_int,
                adjusted_value=check_digit_int,
                running_total=total_sum,
                note=f"pos 12 (check digit): {check_digit_int} x 1 = {check_digit_int}",
            )
        ]

        explanation = (
            f"EAN-13 weighted sum of 13 digits = {total_sum}; "
            f"{total_sum} mod 10 = {remainder} -> "
            + ("VALID." if is_valid else f"INVALID (expected check digit {payload_eval.expected_check_digit}).")
        )
        return AlgorithmEvaluation(
            is_valid=is_valid,
            actual_check_digit=actual_check,
            expected_check_digit=payload_eval.expected_check_digit,
            total_sum=total_sum,
            modulus=10,
            remainder=remainder,
            steps=steps,
            explanation=explanation,
        )
