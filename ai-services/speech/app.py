from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.concurrency import run_in_threadpool
from whisper_service import get_model
from fastapi.middleware.cors import CORSMiddleware

from routes import router as speech_router
from developer_routes import router as developer_router

@asynccontextmanager
async def lifespan(app):
    await run_in_threadpool(get_model)
    yield


app = FastAPI(
    lifespan=lifespan,
    title="LiveTranslate Speech Service",
    version="1.0.0",
)

# ------------------------------------
# CORS
# ------------------------------------

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ------------------------------------
# Production API
# ------------------------------------

app.include_router(speech_router)

# ------------------------------------
# Developer API
# ------------------------------------

app.include_router(developer_router)
# Shared WebSocket transport for all service operations.
import sys
from pathlib import Path as _TransportPath
sys.path.insert(0, str(_TransportPath(__file__).resolve().parents[1] / "shared"))
from websocket_transport import install_websocket
install_websocket(app)
