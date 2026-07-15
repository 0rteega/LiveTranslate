from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from config import (
    HOST,
    PORT,
    SERVICE_NAME,
)

from engine import (
    load_model,
    unload_model,
)

from routes import router


# --------------------------------------------------
# Application Lifecycle
# --------------------------------------------------

@asynccontextmanager
async def lifespan(app: FastAPI):
    """
    Loads the Chatterbox model during
    application startup.

    This ensures the first synthesis request
    is immediately available during a conference.
    """

    load_model()

    yield

    unload_model()


# --------------------------------------------------
# FastAPI
# --------------------------------------------------

app = FastAPI(
    title=f"LiveTranslate {SERVICE_NAME} Service",
    version="0.8.0",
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

# --------------------------------------------------
# Root
# --------------------------------------------------

@app.get("/")
def root():

    return {

        "service": SERVICE_NAME,

        "provider": SERVICE_NAME,

        "status": "running",

        "version": "0.8.0",

    }


# --------------------------------------------------
# Main
# --------------------------------------------------

if __name__ == "__main__":

    import uvicorn

    uvicorn.run(
        "app:app",
        host=HOST,
        port=PORT,
        reload=True,
    )