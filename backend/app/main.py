"""FastDrive API entrypoint (FastAPI modular monolith).

V2 adds scheduling (instructors/vehicles/bookings/availability/
notifications). Due notifications are processed by an in-process
APScheduler job started in the lifespan when ``SCHEDULER_ENABLED`` is true
(disabled in tests via env); there is no Redis queue.
"""
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.routes import (
    audit, auth, bookings, courses, dashboard, documents, enquiries,
    enrollments, guardians, instructors, learners, practice_tests,
    scheduling, signatures, training, trials, vehicles,
)
from app.core.config import settings
from app.core.exceptions import ConflictError

logger = logging.getLogger("fastdrive")


def _process_due_notifications_job() -> None:
    """APScheduler job: deliver due notifications in a fresh session."""
    from app.core.database import SessionLocal
    from app.services.notification_service import process_due_notifications

    try:
        with SessionLocal() as db:
            process_due_notifications(db)
    except Exception:  # keep the scheduler alive; next tick retries
        logger.exception("due-notification processing failed")


@asynccontextmanager
async def lifespan(_app: FastAPI):
    """Start/stop the in-process notification scheduler."""
    scheduler = None
    if settings.scheduler_enabled and settings.environment != "test":
        from apscheduler.schedulers.background import BackgroundScheduler

        scheduler = BackgroundScheduler(timezone=settings.school_timezone)
        scheduler.add_job(
            _process_due_notifications_job, "interval",
            seconds=max(5, settings.notification_poll_seconds),
            id="process-due-notifications", replace_existing=True)
        scheduler.start()
        logger.info(
            "notification scheduler started (every %ss)",
            settings.notification_poll_seconds)
    else:
        logger.info("notification scheduler disabled")
    try:
        yield
    finally:
        if scheduler is not None:
            scheduler.shutdown(wait=False)
            logger.info("notification scheduler stopped")


app = FastAPI(
    title="FastDrive — Learner Management, Scheduling & Training",
    description="FirstGear Driving School learner management, scheduling, "
        "training progress, theory practice tests and guardian access API.",
    version="3.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(ConflictError)
async def conflict_handler(request: Request, exc: ConflictError) -> JSONResponse:
    """409 body: {detail, existing_id?, resource?} per the build contract."""
    body: dict = {"detail": exc.detail}
    if exc.existing_id is not None:
        body["existing_id"] = str(exc.existing_id)
    if exc.resource is not None:
        body["resource"] = exc.resource
    return JSONResponse(status_code=409, content=body)


@app.get("/health", tags=["health"])
def health() -> dict:
    """Liveness probe."""
    return {"status": "ok"}


for module in (auth, dashboard, enquiries, learners, trials, courses,
               enrollments, documents, signatures, audit,
               instructors, vehicles, bookings, scheduling,
               training, practice_tests, guardians):
    app.include_router(module.router, prefix="/api/v1")
