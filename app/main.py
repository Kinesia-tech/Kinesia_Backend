"""Punto de entrada de la aplicación FastAPI (Kinesia Backend)."""

from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1 import api_router
from app.api.v1.health import router as health_router
from app.core.config import CORS_ALLOWED_HEADERS, CORS_ALLOWED_METHODS, get_settings
from app.ml.predictor import get_predictor

settings = get_settings()


@asynccontextmanager
async def lifespan(_: FastAPI):
    """Carga el modelo una sola vez al arrancar si PREDICTOR=model."""
    current = get_settings()
    if current.predictor == "model":
        app.state.predictor = get_predictor("model", current.model_path, current.labels_path)
    yield


app = FastAPI(title=settings.app_name, version="0.1.0", lifespan=lifespan)

# CORS restringido: solo orígenes configurados (nunca `*`), solo los métodos y
# cabeceras que la aplicación usa y sin credenciales (la autenticación es por
# cabecera X-Internal-API-Key, no por cookies).
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=False,
    allow_methods=CORS_ALLOWED_METHODS,
    allow_headers=CORS_ALLOWED_HEADERS,
)

# Rutas de salud: raíz (usada por sondeos) y también bajo /v1.
app.include_router(health_router)
app.include_router(api_router, prefix="/v1")


@app.get("/")
def read_root() -> dict[str, str]:
    return {"message": f"Welcome to {settings.app_name}"}
