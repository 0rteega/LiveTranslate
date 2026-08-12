from __future__ import annotations

from threading import Lock


_lock = Lock()

_requests = 0
_last_processing_ms = 0.0
_average_processing_ms = 0.0
_fastest_ms: float | None = None
_slowest_ms = 0.0


def record(processing_ms: float) -> None:
    global _requests
    global _last_processing_ms
    global _average_processing_ms
    global _fastest_ms
    global _slowest_ms

    value = float(processing_ms)

    with _lock:
        _requests += 1
        _last_processing_ms = value

        if _requests == 1:
            _average_processing_ms = value
        else:
            _average_processing_ms = (
                (
                    _average_processing_ms
                    * (_requests - 1)
                )
                + value
            ) / _requests

        if (
            _fastest_ms is None
            or value < _fastest_ms
        ):
            _fastest_ms = value

        if value > _slowest_ms:
            _slowest_ms = value


def get() -> dict[str, int | float | None]:
    with _lock:
        return {
            "requests": _requests,
            "last_processing_ms": round(
                _last_processing_ms,
                3,
            ),
            "average_processing_ms": round(
                _average_processing_ms,
                3,
            ),
            "fastest_ms": (
                round(
                    _fastest_ms,
                    3,
                )
                if _fastest_ms is not None
                else None
            ),
            "slowest_ms": round(
                _slowest_ms,
                3,
            ),
        }


def reset() -> None:
    global _requests
    global _last_processing_ms
    global _average_processing_ms
    global _fastest_ms
    global _slowest_ms

    with _lock:
        _requests = 0
        _last_processing_ms = 0.0
        _average_processing_ms = 0.0
        _fastest_ms = None
        _slowest_ms = 0.0