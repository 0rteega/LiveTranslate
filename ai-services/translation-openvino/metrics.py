from typing import Optional


requests = 0

last_processing_ms = 0

average_processing_ms = 0

fastest_ms: Optional[int] = None

slowest_ms = 0


def record(processing_ms: int):
    global requests
    global last_processing_ms
    global average_processing_ms
    global fastest_ms
    global slowest_ms

    requests += 1

    last_processing_ms = processing_ms

    if requests == 1:
        average_processing_ms = processing_ms
    else:
        average_processing_ms = int(
            (
                (
                    average_processing_ms
                    * (requests - 1)
                )
                + processing_ms
            )
            / requests
        )

    if (
        fastest_ms is None
        or processing_ms < fastest_ms
    ):
        fastest_ms = processing_ms

    if processing_ms > slowest_ms:
        slowest_ms = processing_ms


def get():
    return {
        "requests":
            requests,

        "last_processing_ms":
            last_processing_ms,

        "average_processing_ms":
            average_processing_ms,

        "fastest_ms":
            fastest_ms,

        "slowest_ms":
            slowest_ms,
    }