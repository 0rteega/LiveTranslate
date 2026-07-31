from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from config import (
    GENERATED_FOLDER,
    HOST,
    PORT,
    SERVICE_NAME,
)

from routes import router


app = FastAPI(
    title="LiveTranslate OmniVoice Service",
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
# Static files
# --------------------------------------------------

GENERATED_FOLDER.mkdir(
    parents=True,
    exist_ok=True,
)

app.mount(
    "/generated",
    StaticFiles(directory=GENERATED_FOLDER),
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
        "provider": "OmniVoice",
        "status": "running",
        "version": "0.7.1",
    }


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(
        "app:app",
        host=HOST,
        port=PORT,
        reload=True,
    )