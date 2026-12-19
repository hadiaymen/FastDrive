"""FastDrive V1 API entrypoint (FastAPI modular monolith)."""
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.routes import (
    audit, auth, courses, dashboard, documents, enquiries, enrollments,
    learners, signatures, trials,
)
from app.core.config import settings
from app.core.exceptions import ConflictError

app = FastAPI(
    title="FastDrive V1 — Learner Management System",
    description="FirstGear Driving School learner management API.",
    version="1.0.0",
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
    """409 body: {detail, existing_id} per the build contract."""
    body: dict = {"detail": exc.detail}
    if exc.existing_id is not None:
        body["existing_id"] = str(exc.existing_id)
    return JSONResponse(status_code=409, content=body)


@app.get("/health", tags=["health"])
def health() -> dict:
    """Liveness probe."""
    return {"status": "ok"}


for module in (auth, dashboard, enquiries, learners, trials, courses,
               enrollments, documents, signatures, audit):
    app.include_router(module.router, prefix="/api/v1")
