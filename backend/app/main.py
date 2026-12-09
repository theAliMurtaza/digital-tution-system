from contextlib import asynccontextmanager
from uuid import uuid4
import logging
import time
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.exc import IntegrityError
from .config import settings
from .db import Base, engine, SessionLocal
from . import (
    models,
    auth,
    marketplace,
    placements,
    finance,
    storage,
    operations,
    followups,
)

logger = logging.getLogger("tutorconnect")


@asynccontextmanager
async def lifespan(app):
    if settings.environment == "development":
        Base.metadata.create_all(engine)
        if settings.seed_demo:
            from .seed import seed

            with SessionLocal() as db:
                seed(db)
    elif not settings.cookie_secure or settings.database_url.startswith("sqlite"):
        raise RuntimeError("Production requires secure cookies and PostgreSQL")
    yield


app = FastAPI(
    title="TutorConnect PK API",
    version="1.0.0",
    lifespan=lifespan,
    docs_url="/docs" if settings.environment == "development" else None,
)
app.add_middleware(
    CORSMiddleware,
    allow_origins=list(
        {settings.frontend_url, "http://127.0.0.1:3000"}
        if settings.environment == "development"
        else {settings.frontend_url}
    ),
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH"],
    allow_headers=["Content-Type", "Idempotency-Key"],
)


@app.middleware("http")
async def security_headers(request: Request, call_next):
    request_id = str(uuid4())
    started = time.monotonic()
    if request.method in {"POST", "PATCH", "PUT", "DELETE"} and request.cookies.get(
        "tc_session"
    ):
        allowed = {settings.frontend_url}
        if settings.environment == "development":
            allowed |= {
                "http://localhost:3000",
                "http://127.0.0.1:3000",
                "http://testserver",
            }
        if request.headers.get("origin") not in allowed:
            return JSONResponse(
                {"detail": "Origin verification failed"}, status_code=403
            )
    response = await call_next(request)
    response.headers.update(
        {
            "X-Request-ID": request_id,
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "no-store",
            "X-Frame-Options": "DENY",
        }
    )
    # Route template only; no query, body, email, cookies or document names.
    logger.info(
        "request id=%s method=%s status=%s duration_ms=%.1f",
        request_id,
        request.method,
        response.status_code,
        (time.monotonic() - started) * 1000,
    )
    return response


@app.exception_handler(IntegrityError)
async def conflict(request, exc):
    return JSONResponse(
        {
            "detail": "This action conflicts with an existing record. Refresh and try again."
        },
        status_code=409,
    )


@app.get("/health")
def health():
    from sqlalchemy import text

    with engine.connect() as conn:
        conn.execute(text("SELECT 1"))
    return {
        "status": "ok",
        "service": "TutorConnect PK",
        "environment": settings.environment,
    }


for router in [
    auth.router,
    auth.me_router,
    marketplace.router,
    placements.router,
    finance.router,
    storage.router,
    operations.router,
    followups.router,
]:
    app.include_router(router, prefix="/api/v1")
