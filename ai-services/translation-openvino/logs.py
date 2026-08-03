from __future__ import annotations

from collections import defaultdict, deque
from datetime import datetime
from itertools import count
from threading import Lock
from typing import Any

from config import SERVICE_NAME


class LogManager:
    def __init__(
        self,
        max_entries: int = 1000,
    ):
        self.logs: deque[dict[str, Any]] = deque(
            maxlen=max_entries,
        )

        # Unique for the lifetime of this service process.
        self._id_counter = count(1)

        # Each run receives its own human-readable sequence.
        self._run_sequences: dict[str, int] = defaultdict(
            int,
        )

        self._lock = Lock()

    @staticmethod
    def _timestamp() -> str:
        """
        Return a timezone-aware ISO-8601 timestamp
        with milliseconds.

        Example:
            2026-07-24T15:41:56.352+01:00
        """

        return datetime.now().astimezone().isoformat(
            timespec="milliseconds",
        )

    def add(
        self,
        level: str,
        message: str,
        *,
        session_id: str | None = None,
        session_name: str | None = None,
        run_id: str | None = None,
        duration_ms: int | float | None = None,
        metadata: dict[str, Any] | None = None,
    ) -> dict[str, Any]:
        """
        Add an OpenVINO Translation service log entry.

        Basic call:

            logs.add(
                "INFO",
                "Health check requested.",
            )

        Session-aware call:

            logs.add(
                "INFO",
                "Translation completed.",
                session_id="session_123",
                session_name="Portuguese to Spanish",
                run_id="run_456",
                duration_ms=1200,
                metadata={
                    "chunkSequence": 1,
                    "sourceLanguage": "pt-PT",
                    "targetLanguages": ["es"],
                },
            )
        """

        normalized_level = (
            level.strip().upper()
            or "INFO"
        )

        normalized_message = message.strip()

        with self._lock:
            entry_id = next(
                self._id_counter,
            )

            sequence: int | None = None

            if run_id:
                self._run_sequences[run_id] += 1

                sequence = self._run_sequences[
                    run_id
                ]

            entry: dict[str, Any] = {
                "id": str(entry_id),
                "timestamp": self._timestamp(),
                "service": SERVICE_NAME,
                "level": normalized_level,
                "message": normalized_message,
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
                entry["durationMs"] = round(
                    float(duration_ms),
                    2,
                )

            if metadata:
                entry["metadata"] = metadata

            self.logs.append(
                entry,
            )

            return entry.copy()

    def get(
        self,
        *,
        session_id: str | None = None,
        run_id: str | None = None,
        level: str | None = None,
    ) -> list[dict[str, Any]]:
        """
        Return logs, optionally filtered by:

        - session
        - run
        - log level
        """

        with self._lock:
            result = list(
                self.logs,
            )

        if session_id is not None:
            result = [
                entry
                for entry in result
                if entry.get("sessionId")
                == session_id
            ]

        if run_id is not None:
            result = [
                entry
                for entry in result
                if entry.get("runId")
                == run_id
            ]

        if level is not None:
            normalized_level = (
                level.strip().upper()
            )

            result = [
                entry
                for entry in result
                if entry.get("level")
                == normalized_level
            ]

        return [
            entry.copy()
            for entry in result
        ]

    def clear(
        self,
        *,
        session_id: str | None = None,
        run_id: str | None = None,
    ) -> int:
        """
        Clear matching logs.

        With no filters, all entries are removed.

        The global log ID does not reset, preventing
        duplicate IDs during the service process.

        Returns the number of entries removed.
        """

        with self._lock:
            original_count = len(
                self.logs,
            )

            if (
                session_id is None
                and run_id is None
            ):
                self.logs.clear()

            else:
                retained_logs = [
                    entry
                    for entry in self.logs
                    if not self._matches_filters(
                        entry,
                        session_id=session_id,
                        run_id=run_id,
                    )
                ]

                self.logs.clear()

                self.logs.extend(
                    retained_logs,
                )

            removed_count = (
                original_count
                - len(self.logs)
            )

        return removed_count

    def reset_run_sequence(
        self,
        run_id: str,
    ) -> None:
        """
        Remove the stored log sequence for a completed
        runtime execution.
        """

        if not run_id:
            raise ValueError(
                "run_id must not be empty.",
            )

        with self._lock:
            self._run_sequences.pop(
                run_id,
                None,
            )

    @staticmethod
    def _matches_filters(
        entry: dict[str, Any],
        *,
        session_id: str | None,
        run_id: str | None,
    ) -> bool:
        matches = True

        if session_id is not None:
            matches = (
                matches
                and entry.get("sessionId")
                == session_id
            )

        if run_id is not None:
            matches = (
                matches
                and entry.get("runId")
                == run_id
            )

        return matches


logs = LogManager()