"""Application configuration loaded from environment variables with safe defaults."""

import os
from functools import lru_cache
from typing import List

from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict


def _default_database_url() -> str:
    """Use /tmp SQLite on Vercel serverless where the project root is read-only."""
    if os.environ.get("VERCEL"):
        return "sqlite:////tmp/check_digit_lab.db"
    return "sqlite:///./check_digit_lab.db"


class Settings(BaseSettings):
    """Central configuration for the Check-Digit Lab backend."""

    app_name: str = "Check-Digit Error Detection Lab"
    app_version: str = "1.0.0"
    api_prefix: str = "/api/v1"
    debug: bool = False
    log_level: str = "INFO"

    cors_origins: List[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
    ]

    # Guardrails / resource limits
    max_input_length: int = 128
    min_number_length: int = 2
    max_number_length: int = 64
    max_bulk_count: int = 20000
    max_batch_trials: int = 50000

    # Persistence
    database_url: str = Field(default_factory=_default_database_url)

    model_config = SettingsConfigDict(
        env_prefix="CDL_",
        env_file=".env",
        extra="ignore",
    )


@lru_cache
def get_settings() -> Settings:
    """Return a cached Settings instance."""
    return Settings()
