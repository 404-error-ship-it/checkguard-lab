"""Error Detection Confidence & Metrics Engine package."""

from app.metrics.calculator import MetricsEngine
from app.metrics.confidence import (
    STATISTICAL_VALIDITY_DISCLAIMER,
    compute_rate_confidence,
)

__all__ = [
    "MetricsEngine",
    "STATISTICAL_VALIDITY_DISCLAIMER",
    "compute_rate_confidence",
]
