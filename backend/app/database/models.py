"""ORM models for experiment history and generated reports (no raw user numbers stored)."""

from datetime import datetime, timezone
import uuid

from sqlalchemy import DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.database import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


def _new_uuid() -> str:
    return str(uuid.uuid4())


class ExperimentRecord(Base):
    """Persisted metadata and aggregate statistics for a bulk or exhaustive experiment."""

    __tablename__ = "experiments"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_uuid)
    experiment_type: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    algorithm: Mapped[str] = mapped_column(String(32), nullable=False, index=True)
    seed: Mapped[int | None] = mapped_column(Integer, nullable=True)
    sample_count: Mapped[int] = mapped_column(Integer, nullable=False)
    number_length: Mapped[int] = mapped_column(Integer, nullable=False)
    parameters_json: Mapped[str] = mapped_column(Text, nullable=False)
    summary_json: Mapped[str] = mapped_column(Text, nullable=False)
    per_error_type_json: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    report: Mapped["ReportRecord | None"] = relationship(
        "ReportRecord",
        back_populates="experiment",
        uselist=False,
        cascade="all, delete-orphan",
    )


class ReportRecord(Base):
    """Persisted JSON and CSV reports linked to an ExperimentRecord."""

    __tablename__ = "reports"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=_new_uuid)
    experiment_id: Mapped[str] = mapped_column(
        String(36),
        ForeignKey("experiments.id", ondelete="CASCADE"),
        nullable=False,
        unique=True,
        index=True,
    )
    report_json: Mapped[str] = mapped_column(Text, nullable=False)
    report_csv: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_utcnow, nullable=False)

    experiment: Mapped[ExperimentRecord] = relationship("ExperimentRecord", back_populates="report")
