"""Dynamic compatibility evaluation for check-digit algorithms."""

from dataclasses import dataclass
from typing import Optional

from app.algorithms.base import CheckDigitAlgorithm

_NUMERIC_GENERAL_FORMATS = {
    "numeric",
    "digits",
    "general",
    "custom",
    "id",
    "identifier",
    "serial",
}

_LUHN_SPECIFIC_FORMATS = {"luhn", "payment_card", "credit_card", "card", "imei", "mod10"}
_EAN13_SPECIFIC_FORMATS = {"ean13", "ean-13", "gtin13", "gtin-13", "isbn13", "isbn-13", "barcode"}


@dataclass(frozen=True)
class CompatibilityResult:
    """Compatibility outcome for a single algorithm against user format/length requirements."""

    algorithm: str
    algorithm_name: str
    algorithm_version: str
    compatible: bool
    resolved_length: Optional[int]
    reason: str


def check_algorithm_compatibility(
    algo: CheckDigitAlgorithm,
    identifier_format: str,
    number_length: Optional[int] = None,
) -> CompatibilityResult:
    """Evaluate format and length compatibility purely from algorithm properties."""
    fmt = identifier_format.strip().lower()

    if fmt in {"alphanumeric", "alpha", "hex", "uuid", "ascii_text"}:
        return CompatibilityResult(
            algorithm=algo.key,
            algorithm_name=algo.name,
            algorithm_version=algo.version,
            compatible=False,
            resolved_length=None,
            reason=(
                f"{algo.name} only supports ASCII digits (0-9) and is incompatible with "
                f"'{identifier_format}' format."
            ),
        )

    if fmt in _EAN13_SPECIFIC_FORMATS and algo.key != "ean13":
        return CompatibilityResult(
            algorithm=algo.key,
            algorithm_name=algo.name,
            algorithm_version=algo.version,
            compatible=False,
            resolved_length=None,
            reason=(
                f"Format '{identifier_format}' specifies the EAN-13/GTIN-13 standard; "
                f"{algo.name} uses a different weighting scheme."
            ),
        )

    if fmt in _LUHN_SPECIFIC_FORMATS and algo.key != "luhn":
        return CompatibilityResult(
            algorithm=algo.key,
            algorithm_name=algo.name,
            algorithm_version=algo.version,
            compatible=False,
            resolved_length=None,
            reason=(
                f"Format '{identifier_format}' requires the Luhn Mod-10 standard; "
                f"{algo.name} is not Luhn-compatible."
            ),
        )

    if (
        fmt not in _NUMERIC_GENERAL_FORMATS
        and fmt not in _LUHN_SPECIFIC_FORMATS
        and fmt not in _EAN13_SPECIFIC_FORMATS
    ):
        return CompatibilityResult(
            algorithm=algo.key,
            algorithm_name=algo.name,
            algorithm_version=algo.version,
            compatible=False,
            resolved_length=None,
            reason=(
                f"Unrecognized identifier format '{identifier_format}'. Supported numeric formats: "
                "numeric, payment_card, imei, ean13, gtin13, isbn13, barcode, custom."
            ),
        )

    target_len = number_length if number_length is not None else algo.default_length

    if algo.fixed_length is not None and target_len != algo.fixed_length:
        return CompatibilityResult(
            algorithm=algo.key,
            algorithm_name=algo.name,
            algorithm_version=algo.version,
            compatible=False,
            resolved_length=None,
            reason=(
                f"{algo.name} requires fixed length {algo.fixed_length} digits "
                f"(requested {target_len})."
            ),
        )

    if target_len < algo.min_length:
        return CompatibilityResult(
            algorithm=algo.key,
            algorithm_name=algo.name,
            algorithm_version=algo.version,
            compatible=False,
            resolved_length=None,
            reason=(
                f"{algo.name} requires at least {algo.min_length} digits "
                f"(requested {target_len})."
            ),
        )

    if algo.max_length is not None and target_len > algo.max_length:
        return CompatibilityResult(
            algorithm=algo.key,
            algorithm_name=algo.name,
            algorithm_version=algo.version,
            compatible=False,
            resolved_length=None,
            reason=(
                f"{algo.name} accepts at most {algo.max_length} digits "
                f"(requested {target_len})."
            ),
        )

    return CompatibilityResult(
        algorithm=algo.key,
        algorithm_name=algo.name,
        algorithm_version=algo.version,
        compatible=True,
        resolved_length=target_len,
        reason=(
            f"{algo.name} supports '{identifier_format}' at length {target_len}."
        ),
    )
