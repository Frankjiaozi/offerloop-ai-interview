"""In-memory session store.

The interface is intentionally small so it can be replaced by Redis/PostgreSQL
later without touching the service or HTTP layers.
"""

from copy import deepcopy
from threading import Lock

_SESSIONS: dict[str, dict] = {}
_LOCK = Lock()


def create(session: dict) -> None:
    with _LOCK:
        _SESSIONS[session["id"]] = deepcopy(session)


def get(session_id: str) -> dict | None:
    with _LOCK:
        session = _SESSIONS.get(session_id)
        return deepcopy(session) if session is not None else None


def update(session: dict) -> None:
    with _LOCK:
        _SESSIONS[session["id"]] = deepcopy(session)


def count() -> int:
    with _LOCK:
        return len(_SESSIONS)
