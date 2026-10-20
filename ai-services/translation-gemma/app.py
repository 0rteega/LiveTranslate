from contextlib import asynccontextmanager
from pathlib import Path
import sys

from fastapi import FastAPI
from fastapi.concurrency import run_in_threadpool
import uvicorn
import config
from routes import router
from translator import translator

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "shared"))
from websocket_transport import install_websocket


@asynccontextmanager
async def lifespan(app):
    try:
        await run_in_threadpool(translator.load)
    except OSError as error:
        if "gated" in str(error).lower() or "403" in str(error):
            raise RuntimeError(
                "TranslateGemma access denied. Accept the model terms at "
                "https://huggingface.co/google/translategemma-4b-it and authenticate "
                "this environment with `hf auth login`, then restart."
            ) from error
        raise
    if config.WARMUP:
        await run_in_threadpool(translator.translate, "Bom dia. Bem-vindos à conferência.", "pt", ["en"])
    yield


app = FastAPI(title=config.SERVICE_NAME, version="0.1.0", lifespan=lifespan)
app.include_router(router)
install_websocket(app)

if __name__ == "__main__":
    uvicorn.run("app:app", host=config.HOST, port=config.PORT, reload=False)
