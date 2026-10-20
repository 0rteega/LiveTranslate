from __future__ import annotations

import logging
import time
from contextlib import asynccontextmanager
from typing import AsyncIterator

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from config import (
    GENERATED_FOLDER,
    HOST,
    PORT,
    SERVICE_NAME,
)
from engine import (
    get_model,
    get_reference_prompt_status,
)
from routes import router


logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(
    app: FastAPI,
) -> AsyncIterator[None]:
    """
    Fully initialize OmniVoice before FastAPI reports the
    application as ready.

    Startup includes:

    - loading the OmniVoice model;
    - applying FlashInfer;
    - running base generation warm-up;
    - preparing all bundled reference voice prompts;
    - caching every prompt in memory.
    """

    logger.info(
        "Starting OmniVoice initialization."
    )

    started = time.perf_counter()

    get_model()

    initialization_ms = (
        time.perf_counter()
        - started
    ) * 1000

    prompt_status = (
        get_reference_prompt_status()
    )

    if not prompt_status["ready"]:
        raise RuntimeError(
            "OmniVoice initialization completed, "
            "but reference voice prompts are not ready."
        )

    logger.info(
        "OmniVoice startup initialization completed: "
        "initialization_ms=%.2f, "
        "reference_prompts=%s/%s, "
        "reference_prompt_load_ms=%s.",
        initialization_ms,
        prompt_status["loaded_voices"],
        prompt_status["registered_voices"],
        prompt_status["load_ms"],
    )

    app.state.omnivoice_initialized = True
    app.state.omnivoice_initialization_ms = (
        initialization_ms
    )
    app.state.reference_prompt_status = (
        prompt_status
    )

    try:
        yield
    finally:
        logger.info(
            "OmniVoice service is shutting down."
        )


app = FastAPI(
    title="LiveTranslate OmniVoice Service",
    version="0.7.1",
    lifespan=lifespan,
)


app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# --------------------------------------------------
# Static files
# --------------------------------------------------

GENERATED_FOLDER.mkdir(
    parents=True,
    exist_ok=True,
)

app.mount(
    "/generated",
    StaticFiles(
        directory=GENERATED_FOLDER,
    ),
    name="generated",
)


# --------------------------------------------------
# Routes
# --------------------------------------------------

app.include_router(
    router,
)


@app.get("/")
def root():
    prompt_status = (
        get_reference_prompt_status()
    )

    return {
        "service": SERVICE_NAME,
        "provider": "OmniVoice",
        "status": (
            "ready"
            if prompt_status["ready"]
            else "initializing"
        ),
        "version": "0.7.1",
        "model_loaded": (
            getattr(
                app.state,
                "omnivoice_initialized",
                False,
            )
        ),
        "reference_prompts": (
            prompt_status
        ),
        "initialization_ms": (
            round(
                getattr(
                    app.state,
                    "omnivoice_initialization_ms",
                    0,
                )
            )
        ),
    }



# Shared WebSocket transport for all service operations.
import sys
from pathlib import Path as _TransportPath
sys.path.insert(0, str(_TransportPath(__file__).resolve().parents[1] / "shared"))
from websocket_transport import install_websocket
install_websocket(app)

if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "app:app",
        host=HOST,
        port=PORT,
        reload=False,
    )