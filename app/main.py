import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

APP_NAME = os.getenv("APP_NAME", "Kinesia API")
CORS_ORIGINS = [
    origin.strip()
    for origin in os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",")
    if origin.strip()
]

app = FastAPI(title=APP_NAME, version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/")
def read_root() -> dict[str, str]:
    return {"message": f"Welcome to {APP_NAME}"}


@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok"}
