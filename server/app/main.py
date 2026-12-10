import os

from fastapi import FastAPI
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from starlette.exceptions import HTTPException as StarletteHTTPException
from dotenv import load_dotenv

from app import __version__
from app.api import posts, reports, sessions
from app.core.errors import (
    http_exception_handler,
    unhandled_exception_handler,
    validation_exception_handler,
)

load_dotenv()

app = FastAPI(
    title="AI Interview API",
    version=__version__,
    description="AI mock-interview framework with deterministic fake data.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        origin.strip()
        for origin in os.getenv(
            "CORS_ORIGINS",
            "http://127.0.0.1:5173,http://localhost:5173",
        ).split(",")
        if origin.strip()
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.add_exception_handler(StarletteHTTPException, http_exception_handler)
app.add_exception_handler(RequestValidationError, validation_exception_handler)
app.add_exception_handler(Exception, unhandled_exception_handler)

app.include_router(posts.router)
app.include_router(sessions.router)
app.include_router(reports.router)


@app.get("/api/health")
def health() -> dict:
    """Liveness probe with fake-mode capability flags."""
    return {"status": "ok", "llm_ok": False, "rag_ok": False, "mode": "fake"}


@app.get("/")
def root() -> dict[str, str]:
    return {"name": "AI Interview API", "docs": "/docs", "health": "/api/health"}
