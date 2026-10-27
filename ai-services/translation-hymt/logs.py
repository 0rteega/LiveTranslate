from __future__ import annotations

from collections import deque
from datetime import datetime
from threading import Lock
from typing import Any


MAX_LOG_ENTRIES = 1000

_lock = Lock()
_logs: deque[dict[str, Any]] = deque(
    maxlen=MAX_LOG_ENTRIES,
)
_next_id = 1


def add(
    service: str,
    level: str,
    message: str,
    *,
    session_id: str | None = None,
    session_name: str | None = None,
    run_id: str | None = None,
    sequence: int | None = None,
    duration_ms: float | None = None,
    metadata: dict[str, Any] | None = None,
) -> dict[str, Any]:
    global _next_id

    with _lock:
        entry = {
            "id": str(_next_id),
            "timestamp": datetime.now().astimezone().isoformat(
                timespec="milliseconds",
            ),
            "service": service,
            "level": level.upper(),
            "message": message,
            "sessionId": session_id,
            "sessionName": session_name,
            "runId": run_id,
            "sequence": sequence,
            "durationMs": (
                round(
                    float(duration_ms),
                )
                if duration_ms is not None
                else None
            ),
            "metadata": metadata,
        }

        _logs.append(entry)
        _next_id += 1

        return dict(entry)


def get() -> list[dict[str, Any]]:
    with _lock:
        return [
            dict(entry)
            for entry in _logs
        ]


def clear() -> int:
    global _next_id

    with _lock:
        removed_entries = len(_logs)
        _logs.clear()
        _next_id = 1

        return removed_entries