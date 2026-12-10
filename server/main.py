"""Compatibility entry point.

Run either:
    uvicorn main:app
    uvicorn app.main:app
"""

from app.main import app

__all__ = ["app"]
