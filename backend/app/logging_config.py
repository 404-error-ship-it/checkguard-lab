"""Logging configuration with safeguards against leaking submitted numbers."""

import logging
import re
import sys


# Redact contiguous runs of 6+ digits from log messages so user-submitted numbers
# (cards, barcodes, IDs) never leak into application logs.
_LONG_DIGITS_RE = re.compile(r"\b\d{6,}\b")


class RedactSensitiveNumbersFilter(logging.Filter):
    """Mask long numeric sequences in log records to prevent accidental number leaks."""

    def filter(self, record: logging.LogRecord) -> bool:
        if isinstance(record.msg, str):
            record.msg = _LONG_DIGITS_RE.sub("[REDACTED_DIGITS]", record.msg)
        if record.args:
            sanitized_args = []
            for arg in record.args if isinstance(record.args, tuple) else (record.args,):
                if isinstance(arg, str):
                    sanitized_args.append(_LONG_DIGITS_RE.sub("[REDACTED_DIGITS]", arg))
                else:
                    sanitized_args.append(arg)
            record.args = tuple(sanitized_args) if isinstance(record.args, tuple) else sanitized_args[0]
        return True


def configure_logging(level: str = "INFO") -> None:
    """Configure root logging with structured formatting and number-redaction filter."""
    numeric_level = getattr(logging, level.upper(), logging.INFO)
    handler = logging.StreamHandler(sys.stdout)
    handler.setFormatter(
        logging.Formatter(
            fmt="%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
            datefmt="%Y-%m-%dT%H:%M:%S",
        )
    )
    handler.addFilter(RedactSensitiveNumbersFilter())

    root_logger = logging.getLogger()
    root_logger.handlers.clear()
    root_logger.setLevel(numeric_level)
    root_logger.addHandler(handler)
