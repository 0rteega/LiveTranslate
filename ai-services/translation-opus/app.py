from __future__ import annotations

import uvicorn
from fastapi import FastAPI

from config import HOST, PORT
from routes import router


app = FastAPI(
    title="LiveTranslate OPUS Translation Service",
    version="0.1.0",
)

app.include_router(router)


if __name__ == "__main__":
    uvicorn.run(
        "app:app",
        host=HOST,
        port=PORT,
        reload=False,
    )
