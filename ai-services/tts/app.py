from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from config import (
    HOST,
    PORT,
)

from routes import router

app = FastAPI(
    title="LiveTranslate TTS Service",
    version="0.6.2",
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
        "service": "LiveTranslate TTS",
        "status": "running",
    }


if __name__ == "__main__":

    import uvicorn

    uvicorn.run(
        "app:app",
        host=HOST,
        port=PORT,
        reload=True,
    )