"""FastAPI application entry point for Check-Digit Error Detection Lab."""

import logging
import os
from contextlib import asynccontextmanager
from typing import Dict

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.metrics_routes import router as metrics_router
from app.api.pattern_routes import router as pattern_router
from app.api.recommendation_routes import router as recommendation_router
from app.api.routes import router as api_router
from app.config import get_settings
from app.database.database import init_db
from app.exceptions import register_exception_handlers
from app.logging_config import configure_logging

logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Initialize logging and database tables on startup."""
    settings = get_settings()
    configure_logging(settings.log_level)
    if os.environ.get("VERCEL"):
        init_db()
    init_db()
    logger.info("Starting %s v%s", settings.app_name, settings.app_version)
    yield
    logger.info("Shutting down %s", settings.app_name)


def create_app() -> FastAPI:
    """Create and configure the FastAPI application instance."""
    settings = get_settings()
    configure_logging(settings.log_level)
    if os.environ.get("VERCEL"):
        init_db()

    application = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description=(
            "API for validating check-digit identifiers, computing check digits with "
            "step-by-step traces, simulating human transcription errors, and running "
            "statistical and exhaustive detection experiments."
        ),
        lifespan=lifespan,
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    register_exception_handlers(application)

    @application.get(
        f"{settings.api_prefix}/health",
        tags=["system"],
        summary="Service health check",
    )
    def health_check() -> Dict[str, str]:
        return {
            "status": "ok",
            "service": settings.app_name,
            "version": settings.app_version,
        }

    application.include_router(api_router, prefix=settings.api_prefix)
    application.include_router(recommendation_router, prefix=settings.api_prefix)
    application.include_router(metrics_router, prefix=settings.api_prefix)
    application.include_router(pattern_router, prefix=settings.api_prefix)

    return application


app = create_app()
