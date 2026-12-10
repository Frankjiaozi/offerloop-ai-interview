from typing import Literal

from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field

from app.services import interview_service

router = APIRouter(prefix="/api", tags=["sessions"])


def _key_error_detail(exc: KeyError) -> str:
    return str(exc.args[0]) if exc.args else "resource not found"


class CreateSessionRequest(BaseModel):
    post_id: str = Field(min_length=1)
    mode: Literal["text", "voice"] = "text"


@router.post("/sessions")
def create_session(payload: CreateSessionRequest) -> dict:
    """Create a fake interview session and return the first question."""
    try:
        return interview_service.create_session(payload.post_id, payload.mode)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=_key_error_detail(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


class AnswerRequest(BaseModel):
    content: str = Field(min_length=1)
    mode: Literal["text", "voice"] = "text"
    duration_ms: int = Field(default=0, ge=0)


@router.post("/sessions/{session_id}/answer")
def submit_answer(session_id: str, payload: AnswerRequest) -> dict:
    """Record one answer and return the next fake question."""
    try:
        return interview_service.submit_answer(
            session_id,
            payload.content,
            payload.mode,
            payload.duration_ms,
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=_key_error_detail(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc


@router.post("/sessions/{session_id}/finish")
def finish_session(session_id: str) -> dict:
    """Finish the current interview and return a report id."""
    try:
        return interview_service.finish_session(session_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=_key_error_detail(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
