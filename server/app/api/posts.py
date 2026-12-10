from fastapi import APIRouter

from app.services import interview_service

router = APIRouter(prefix="/api", tags=["posts"])


@router.get("/posts")
def list_posts() -> dict:
    """Return the fixed post catalog used by the selection page."""
    return {"items": interview_service.list_posts()}
