from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from config import (
    HOST,
    PORT,
    SERVICE_NAME,
)

from routes import router

app = FastAPI(
    title="LiveTranslate Kokoro Service",
    version="0.7.1",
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
# Static Files
# --------------------------------------------------

generated_path = Path("generated")
generated_path.mkdir(exist_ok=True)

app.mount(
    "/generated",
    StaticFiles(directory=generated_path),
    name="generated",
)

# --------------------------------------------------
# Routes
# --------------------------------------------------

app.include_router(router)


@app.get("/")
def root():

    return {
        "service": SERVICE_NAME,
        "provider": "Kokoro",
        "status": "running",
        "version": "0.7.1",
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
        reload=True,
    )