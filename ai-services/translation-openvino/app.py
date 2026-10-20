from __future__ import annotations

from contextlib import asynccontextmanager
from typing import AsyncIterator

from fastapi import FastAPI
from fastapi.concurrency import run_in_threadpool
from fastapi.middleware.cors import CORSMiddleware

from config import SERVICE_NAME
from logs import logs
from routes import router
from translator import (
    get_translator_status,
    initialize_translator,
)


@asynccontextmanager
async def lifespan(
    app: FastAPI,
) -> AsyncIterator[None]:
    """
    Initialize the complete MADLAD worker pool before FastAPI
    finishes starting.

    Startup fails if any configured worker cannot load. The
    application therefore never enters a partially ready state.
    """

    logs.add(
        "INFO",
        "Translation service startup initiated.",
    )

    try:
        pool = await run_in_threadpool(
            initialize_translator,
        )

        if not pool.ready:
            raise RuntimeError(
                "Translation worker pool initialized "
                "but did not report ready."
            )

        if len(pool.workers) != pool.worker_count:
            raise RuntimeError(
                "Translation worker pool loaded an unexpected "
                "number of workers. "
                f"Expected {pool.worker_count}, "
                f"loaded {len(pool.workers)}."
            )

        logs.add(
            "INFO",
            "Translation service startup completed.",
            metadata={
                "workerCount": pool.worker_count,
                "loadedWorkers": len(pool.workers),
                "poolLoadSeconds": round(
                    pool.load_seconds,
                    4,
                ),
            },
        )

    except Exception as error:
        logs.add(
            "ERROR",
            "Translation service startup failed.",
            metadata={
                "errorType": type(error).__name__,
                "error": str(error),
            },
        )

        raise

    yield

    status = get_translator_status()

    logs.add(
        "INFO",
        "Translation service shutdown completed.",
        metadata={
            "loadedWorkers": status[
                "loaded_workers"
            ],
        },
    )


app = FastAPI(
    title=SERVICE_NAME,
    description=(
        "MADLAD-400 OpenVINO translation service "
        "for LiveTranslate."
    ),
    version="1.0.0",
    lifespan=lifespan,
)


app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


app.include_router(
    router,
)


@app.get("/")
async def root() -> dict[str, str]:
    """
    Basic service discovery endpoint.
    """

    return {
        "service": SERVICE_NAME,
        "status": "running",
    }
# Shared WebSocket transport for all service operations.
import sys
from pathlib import Path as _TransportPath
sys.path.insert(0, str(_TransportPath(__file__).resolve().parents[1] / "shared"))
from websocket_transport import install_websocket
install_websocket(app)
