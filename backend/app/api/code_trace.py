"""Runtime introspection for live backend code inspection in the frontend workbench."""

import inspect
from pathlib import Path
from typing import Any, Callable, Dict, List, Optional, Tuple

from app.algorithms.ean13 import EAN13Algorithm
from app.algorithms.luhn import LuhnAlgorithm
from app.analytics.bulk_runner import ExperimentEngine
from app.exceptions import InvalidInputError
from app.generators.number_generator import NumberGenerator
from app.metrics.calculator import MetricsEngine
from app.recommendation.engine import RecommendationEngine
from app.simulator.error_simulator import ErrorSimulator

_BACKEND_ROOT = Path(__file__).resolve().parents[2]

_StageRule = Tuple[str, str, List[str]]

_TRACE_TARGETS: Dict[
    Tuple[str, str],
    Tuple[Callable[..., Any], str, List[_StageRule]],
] = {
    ("validate", "luhn"): (
        LuhnAlgorithm.validate_digits,
        "LuhnAlgorithm.validate_digits",
        [
            ("Reverse Scan", "Walk digits right-to-left starting at the check digit.", ["reversed(number)", "pos_from_left ="]),
            ("Double & Fold", "Double odd offsets from the right and fold values > 9 by subtracting 9.", ["offset_from_right % 2 == 1", "_double_and_fold"]),
            ("Modulo-10 Check", "Sum folded digits and require remainder mod 10 == 0.", ["remainder = running_total % 10", "is_valid = remainder == 0"]),
        ],
    ),
    ("compute", "luhn"): (
        LuhnAlgorithm.compute_check_digit,
        "LuhnAlgorithm.compute_check_digit",
        [
            ("Reverse Payload", "Walk payload digits right-to-left (rightmost digit sits next to check digit).", ["reversed(payload)", "offset_from_right % 2 == 0"]),
            ("Weight & Fold", "Double even right-offsets and subtract 9 when raw product > 9.", ["_double_and_fold"]),
            ("Check Digit", "Solve (10 - (running_total % 10)) % 10 so full number passes Mod 10.", ["remainder = running_total % 10", "check_digit ="]),
        ],
    ),
    ("validate", "ean13"): (
        EAN13Algorithm.validate_digits,
        "EAN13Algorithm.validate_digits",
        [
            ("Payload Weights", "Compute alternating 1x / 3x weighted sum over the first 12 digits.", ["compute_check_digit(payload)"]),
            ("Add Check Digit", "Replace expected check digit with actual 13th digit in total sum.", ["total_sum =", "check_digit_int ="]),
            ("Modulo-10 Check", "Verify total_sum % 10 == 0 and compare actual vs expected check digit.", ["remainder = total_sum % 10", "is_valid = remainder == 0"]),
        ],
    ),
    ("compute", "ean13"): (
        EAN13Algorithm.compute_check_digit,
        "EAN13Algorithm.compute_check_digit",
        [
            ("1x / 3x Weights", "Alternate weight 1 (even index) and weight 3 (odd index) across 12 digits.", ["weight = 1 if idx % 2 == 0 else 3", "product = digit * weight"]),
            ("Accumulate", "Add each weighted product into running_total without digit folding.", ["running_total += product"]),
            ("Solve Check Digit", "Pick (10 - (running_total % 10)) % 10 for the 13th digit.", ["remainder = running_total % 10", "check_digit ="]),
        ],
    ),
    ("simulate", "*"): (
        ErrorSimulator.simulate,
        "ErrorSimulator.simulate",
        [
            ("Pre-Validate", "Confirm the baseline identifier is valid before injecting an error.", ["orig_check = self._validator.validate"]),
            ("Inject Mutation", "Apply single/double substitution, transposition, deletion, or insertion.", ["handler = self._handlers", "mutated, skipped,"]),
            ("Re-Validate", "Pass mutated string back through the validator to test detection vs slip.", ["mutated_check = self._validator.validate", "detected = not mutated_check.is_valid"]),
        ],
    ),
    ("exhaustive", "*"): (
        ExperimentEngine.run_exhaustive,
        "ExperimentEngine.run_exhaustive",
        [
            ("All Substitutions", "Enumerate every single-digit change (n * 9 trials) across all positions.", ["ErrorType.SINGLE_SUBSTITUTION", "for digit in"]),
            ("All Transpositions", "Enumerate every adjacent digit swap (n - 1 pairs), flagging blind spots.", ["ErrorType.ADJACENT_TRANSPOSITION", "undetected_trans"]),
            ("Aggregate Stats", "Summarize detection coverage, no-op skips, and Wilson 95% confidence bounds.", ["aggregate_simulation_results"]),
        ],
    ),
    ("generate", "*"): (
        NumberGenerator.generate,
        "NumberGenerator.generate",
        [
            ("Resolve Bounds", "Validate target length against fixed/min/max algorithm bounds.", ["_resolve_length"]),
            ("Seeded RNG", "Generate full digit-space payloads (including leading zeros) using isolated RNG.", ["rng = random.Random", "compute_check_digit(payload)"]),
            ("Self-Verify", "Verify each emitted number passes validator before returning.", ["self._validator.validate"]),
        ],
    ),
    ("metrics", "*"): (
        MetricsEngine.analyze,
        "MetricsEngine.analyze",
        [
            ("Generate Corpus", "Create seeded synthetic valid baseline numbers at requested sample size.", ["self._generator.generate", "mutation_rng ="]),
            ("Run Error Trials", "Inject each selected error category and time real validator calls.", ["self._simulator.simulate", "perf_counter()"]),
            ("Confidence & FAR/FRR", "Compute Wilson 95% CIs, false acceptance rate, and false rejection rate.", ["compute_rate_confidence", "far_pct ="]),
        ],
    ),
    ("bulk", "*"): (
        ExperimentEngine.run_bulk,
        "ExperimentEngine.run_bulk",
        [
            ("Deterministic Seed", "Isolate RNG for reproducible synthetic numbers and error injection.", ["random.Random", "generate("]),
            ("Simulate Categories", "Run controlled mutation trials for each requested error type.", ["self._simulator.simulate"]),
            ("Compute Digest", "Persist aggregate summary and SHA-256 non-identifying digest.", ["summarize_overall"]),
        ],
    ),
    ("recommend", "*"): (
        RecommendationEngine.recommend,
        "RecommendationEngine.recommend",
        [
            ("Compatibility Gate", "Filter registered standards by identifier format and length rules.", ["check_algorithm_compatibility"]),
            ("Empirical Benchmark", "Reuse stored compatible benchmarks or run deterministic simulations.", ["_benchmark_candidate"]),
            ("Weighted Scoring", "Rank compatible standards by user importance weights and confidence.", ["compute_weighted_score"]),
        ],
    ),
}


def resolve_code_trace(operation: str, algorithm: Optional[str] = "luhn") -> Dict[str, Any]:
    """Extract live Python source lines and execution stage highlights for an operation."""
    op_key = operation.strip().lower()
    algo_key = (algorithm or "luhn").strip().lower()

    target = _TRACE_TARGETS.get((op_key, algo_key)) or _TRACE_TARGETS.get((op_key, "*"))
    if target is None:
        valid_ops = sorted({op for op, _ in _TRACE_TARGETS})
        raise InvalidInputError(
            f"Unsupported code trace operation '{operation}'.",
            code="invalid_code_trace_operation",
            details={"supported_operations": valid_ops},
        )

    fn, symbol, stage_rules = target
    lines, start_line = inspect.getsourcelines(fn)
    end_line = start_line + len(lines) - 1

    src_file = Path(inspect.getsourcefile(fn) or "").resolve()
    try:
        rel_path = f"backend/{src_file.relative_to(_BACKEND_ROOT).as_posix()}"
    except ValueError:
        rel_path = src_file.name

    stages: List[Dict[str, Any]] = []
    highlight_set: set[int] = set()
    for stage_name, summary, anchors in stage_rules:
        matched_lines: List[int] = []
        for offset, line in enumerate(lines):
            if any(anchor in line for anchor in anchors):
                line_no = start_line + offset
                matched_lines.append(line_no)
                highlight_set.add(line_no)
        stages.append(
            {
                "stage": stage_name,
                "summary": summary,
                "lines": matched_lines,
            }
        )

    return {
        "operation": op_key,
        "algorithm": algo_key,
        "module_path": rel_path,
        "symbol": symbol,
        "start_line": start_line,
        "end_line": end_line,
        "highlight_lines": sorted(highlight_set),
        "source": "".join(lines).rstrip("\n"),
        "pipeline_stages": stages,
    }
