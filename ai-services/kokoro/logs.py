from collections import deque
from datetime import datetime
from threading import Lock

_MAX_LOGS = 1000

_logs = deque(maxlen=_MAX_LOGS)
_lock = Lock()

_next_id = 1


def _new_id() -> str:
    global _next_id

    value = str(_next_id)
    _next_id += 1

    return value


def add(
    service: str,
    level: str,
    message: str,
    *,
    session_id: str | None = None,
    session_name: str | None = None,
    run_id: str | None = None,
    sequence: int | None = None,
    duration_ms: float | int | None = None,
    metadata: dict | None = None,
):

    entry = {
        "id": _new_id(),
        "timestamp": datetime.now().astimezone().isoformat(timespec="milliseconds"),
        "service": service,
        "level": level,
        "message": message,
    }

    if session_id:
        entry["sessionId"] = session_id

    if session_name:
        entry["sessionName"] = session_name

    if run_id:
        entry["runId"] = run_id

    if sequence is not None:
        entry["sequence"] = sequence

    if duration_ms is not None:
        entry["durationMs"] = round(float(duration_ms))

    if metadata:
        entry["metadata"] = metadata

    with _lock:
        _logs.append(entry)


def get():
    with _lock:
        return list(_logs)


def clear():

    with _lock:
        _logs.clear()

    add(
        "Kokoro",
        "INFO",
        "Log history cleared.",
    )