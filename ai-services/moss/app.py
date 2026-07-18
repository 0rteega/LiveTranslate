"""
LiveTranslate - MOSS TTS Provider

FastAPI application entry point for the MOSS provider.
"""

from contextlib import asynccontextmanager

import uvicorn
from fastapi import FastAPI

from config import HOST, PORT, PROVIDER_NAME, PROVIDER_VERSION
from engine import engine
from logs import get_logger
from routes import router

logger = get_logger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    """
    Manage provider startup and shutdown.
    """

    logger.info(
        "%s provider v%s starting on %s:%s",
        PROVIDER_NAME,
        PROVIDER_VERSION,
        HOST,
        PORT,
    )

    engine.startup()

    try:
        yield
    finally:
        engine.shutdown()
        logger.info("%s provider stopped.", PROVIDER_NAME)


app = FastAPI(
    title="LiveTranslate MOSS TTS Provider",
    description="MOSS TTS provider service for LiveTranslate.",
    version=PROVIDER_VERSION,
    lifespan=lifespan,
)

app.include_router(router)


@app.get("/", tags=["System"])
async def root():
    """
    Basic service discovery endpoint.
    """

    return {
        "service": "LiveTranslate MOSS TTS Provider",
        "provider": PROVIDER_NAME,
        "version": PROVIDER_VERSION,
        "docs": "/docs",
        "health": "/health",
    }


if __name__ == "__main__":
    uvicorn.run(
        "app:app",
        host=HOST,
        port=PORT,
        reload=False,
    )