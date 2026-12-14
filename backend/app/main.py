"""NexusVision backend entrypoint."""
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import get_settings
from app.core.errors import register_error_handlers
from app.core.logging import setup_logging
from app.core.security import ensure_secret_configured
from app.api.routes import analyses, audit, auth, events, results

settings = get_settings()
setup_logging(settings.log_level)
logger = logging.getLogger("nexusvision")


@asynccontextmanager
async def lifespan(_: FastAPI):
    ensure_secret_configured()  # refuse to start without a real JWT secret
    settings.storage_root.mkdir(parents=True, exist_ok=True)
    logger.info("%s backend starting (storage: %s)", settings.app_name, settings.storage_root)
    try:
        from app.workers import analysis_worker

        analysis_worker.recover_jobs()
    except Exception:  # noqa: BLE001  - e.g. DB not up yet; the API should still start
        logger.exception("Job recovery on startup failed")
    yield


app = FastAPI(
    title=f"{settings.app_name} API",
    description="Video surveillance analysis and threat detection backend.",
    version="0.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_methods=["*"],
    allow_headers=["*"],
)
register_error_handlers(app)
app.include_router(auth.router)
app.include_router(analyses.router)
app.include_router(results.router)
app.include_router(events.router)
app.include_router(audit.router)


@app.get("/health", tags=["health"])
def health():
    return {"status": "ok", "app": settings.app_name}


@app.get("/health/db", tags=["health"])
def health_db():
    from app.core.errors import AppError
    from app.database.connection import check_database

    try:
        check_database()
    except Exception as exc:  # noqa: BLE001
        logger.error("Database health check failed: %s", exc)
        raise AppError(503, "database_unavailable", "Database is not reachable") from exc
    return {"status": "ok", "database": "connected"}
