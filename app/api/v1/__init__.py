"""Agrega todos los endpoints de la versión v1 de la API."""

from fastapi import APIRouter

from app.api.v1 import health, recognize

api_router = APIRouter()
api_router.include_router(health.router)
api_router.include_router(recognize.router)

__all__ = ["api_router"]
