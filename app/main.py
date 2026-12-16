"""Punto de entrada de la aplicación FastAPI (Kinesia Backend)."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1 import api_router
from app.api.v1.health import router as health_router
from app.core.config import get_settings

settings = get_settings()
app = FastAPI(title=settings.app_name, version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Rutas de salud: raíz (usada por sondeos) y también bajo /v1.
app.include_router(health_router)
app.include_router(api_router, prefix="/v1")


@app.get("/")
def read_root() -> dict[str, str]:
    return {"message": f"Welcome to {settings.app_name}"}
