from __future__ import annotations

from contextlib import asynccontextmanager

import uvicorn
from fastapi import FastAPI

from config import HOST, PORT
from routes import router, worker_pool, run_startup_warmup


@asynccontextmanager
async def lifespan(app: FastAPI):
    worker_pool.load()
    run_startup_warmup()

    yield


app = FastAPI(
    title="LiveTranslate OPUS Translation Service",
    version="0.1.0",
    lifespan=lifespan,
)

app.include_router(router)


if __name__ == "__main__":
    uvicorn.run(
        "app:app",
        host=HOST,
        port=PORT,
        reload=False,
    )