"""Interview orchestration: create session, record turns, finish, report."""

from datetime import datetime, timezone
from uuid import uuid4

from app.ai import fake_ai
from app.store import memory


def _now() -> str:
    return datetime.now(timezone.utc).isoformat()


def list_posts() -> list[dict]:
    return fake_ai.list_posts()


def create_session(post_id: str, mode: str = "text") -> dict:
    post = fake_ai.get_post(post_id)
    if post is None:
        raise KeyError(f"post not found: {post_id}")

    questions = fake_ai.get_questions(post_id)
    if not questions:
        raise ValueError(f"no questions configured for post: {post_id}")

    session = {
        "id": f"sess-{uuid4().hex[:8]}",
        "post": post,
        "mode": mode,
        "questions": questions,
        "answers": [],
        "status": "ongoing",
        "created_at": _now(),
        "finished_at": None,
    }
    memory.create(session)

    return {
        "session_id": session["id"],
        "post_id": post["id"],
        "post": post,
        "mode": mode,
        "status": session["status"],
        "total_questions": len(questions),
        "asked": 0,
        "first_question": fake_ai.public_question(questions[0], 0),
    }


def submit_answer(
    session_id: str,
    content: str,
    mode: str = "text",
    duration_ms: int = 0,
) -> dict:
    session = memory.get(session_id)
    if session is None:
        raise KeyError(f"session not found: {session_id}")
    if session["status"] == "finished":
        raise ValueError("session is already finished")

    asked = len(session["answers"])
    if asked >= len(session["questions"]):
        raise ValueError("all questions have already been answered")

    question = session["questions"][asked]
    session["answers"].append(
        {
            "question": question,
            "content": content,
            "mode": mode,
            "duration_ms": duration_ms,
            "answered_at": _now(),
        }
    )

    asked = len(session["answers"])
    total = len(session["questions"])
    finished = asked >= total
    if finished:
        session["status"] = "finished"
        session["finished_at"] = _now()
    memory.update(session)

    next_question = None
    if not finished:
        next_question = fake_ai.public_question(
            session["questions"][asked], asked
        )

    return {
        "session_id": session_id,
        "is_followup": False,
        "next_question": next_question,
        "progress": {"asked": asked, "total": total},
        "finished": finished,
        "status": session["status"],
    }


def finish_session(session_id: str) -> dict:
    session = memory.get(session_id)
    if session is None:
        raise KeyError(f"session not found: {session_id}")

    if session["status"] != "finished":
        if not session["answers"]:
            raise ValueError("at least one answer is required before finishing")
        session["status"] = "finished"
        session["finished_at"] = _now()
        memory.update(session)

    return {"report_id": session_id, "status": "finished"}


def get_report(session_id: str) -> dict:
    session = memory.get(session_id)
    if session is None:
        raise KeyError(f"session not found: {session_id}")
    if session["status"] != "finished":
        raise ValueError("session is not finished yet")
    return fake_ai.build_report(session)
