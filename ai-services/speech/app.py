from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from routes import router as speech_router
from developer_routes import router as developer_router

app = FastAPI(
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