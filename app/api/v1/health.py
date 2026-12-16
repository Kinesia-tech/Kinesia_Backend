"""Endpoint de salud: comprueba que el servidor esté vivo."""

from fastapi import APIRouter

from app.schemas.health import HealthResponse

router = APIRouter(tags=["health"])


@router.get(
    "/health",
    response_model=HealthResponse,
    summary="Estado del servidor",
)
def health_check() -> HealthResponse:
    """Devuelve `{"status": "ok"}` si el servidor está operativo.

    Pensado para sondeos (load balancer, App Runner, monitoreo y pruebas manuales
    en http://localhost:8000/docs).
    """
    return HealthResponse(status="ok")
