class Metrics:

    def __init__(self):

        self.requests = 0

        self.last_processing_ms = 0
        self.average_processing_ms = 0

        self.fastest_ms = None
        self.slowest_ms = 0

    def add(self, processing_ms: int):

        self.requests += 1

        self.last_processing_ms = processing_ms

        if self.fastest_ms is None:
            self.fastest_ms = processing_ms
        else:
            self.fastest_ms = min(
                self.fastest_ms,
                processing_ms,
            )

        self.slowest_ms = max(
            self.slowest_ms,
            processing_ms,
        )

        self.average_processing_ms = int(
            (
                (
                    self.average_processing_ms
                    * (self.requests - 1)
                )
                + processing_ms
            )
            / self.requests
        )


metrics = Metrics()