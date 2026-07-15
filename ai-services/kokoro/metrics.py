metrics = {
    "requests": 0,
    "last_processing_ms": 0,
    "average_processing_ms": 0,
    "fastest_ms": None,
    "slowest_ms": 0,
}


def record(processing_ms: int):

    metrics["requests"] += 1
    metrics["last_processing_ms"] = processing_ms

    total = metrics["average_processing_ms"] * (
        metrics["requests"] - 1
    )

    metrics["average_processing_ms"] = (
        total + processing_ms
    ) / metrics["requests"]

    if (
        metrics["fastest_ms"] is None
        or processing_ms < metrics["fastest_ms"]
    ):
        metrics["fastest_ms"] = processing_ms

    if processing_ms > metrics["slowest_ms"]:
        metrics["slowest_ms"] = processing_ms


def get():
    return metrics