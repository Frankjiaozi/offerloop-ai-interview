from fastapi import APIRouter, HTTPException

from app.services import interview_service

router = APIRouter(prefix="/api", tags=["reports"])


def _key_error_detail(exc: KeyError) -> str:
    return str(exc.args[0]) if exc.args else "resource not found"


@router.get("/sessions/{session_id}/report")
def get_report(session_id: str) -> dict:
    """Return the deterministic fake report for a finished session."""
    try:
        return interview_service.get_report(session_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=_key_error_detail(exc)) from exc
    except ValueError as exc:
        raise HTTPException(status_code=409, detail=str(exc)) from exc
