"""Esquema del endpoint de salud (health check)."""

from pydantic import BaseModel, Field


class HealthResponse(BaseModel):
    """Respuesta de sondeo para saber si el servidor está vivo."""

    status: str = Field(default="ok", description="Estado del servidor.")
