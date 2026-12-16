"""Tests de la estructura de rutas y del health check (HU de organización + /health)."""

from fastapi.testclient import TestClient

from app.core.config import get_settings
from app.main import app

client = TestClient(app)


def test_read_root() -> None:
    """La bienvenida usa el APP_NAME configurado (entorno o .env)."""
    response = client.get("/")

    assert response.status_code == 200
    assert response.json() == {"message": f"Welcome to {get_settings().app_name}"}


def test_health_check_returns_status_ok() -> None:
    """GET /health debe responder exactamente {"status": "ok"} (servidor vivo)."""
    response = client.get("/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_health_check_is_available_under_v1_too() -> None:
    response = client.get("/v1/health")

    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_docs_are_available_for_manual_testing() -> None:
    """La HU pide probar los endpoints en http://localhost:8000/docs."""
    assert client.get("/docs").status_code == 200
    assert client.get("/openapi.json").status_code == 200


def test_expected_routes_are_registered() -> None:
    """Comprueba las rutas publicadas leyendo el esquema OpenAPI de la app."""
    schema = client.get("/openapi.json").json()
    paths = set(schema["paths"])

    assert "/" in paths
    assert "/health" in paths
    assert "/v1/health" in paths
    assert "/v1/recognize" in paths


def test_openapi_documents_the_v1_endpoints() -> None:
    schema = client.get("/openapi.json").json()

    assert "get" in schema["paths"]["/health"]
    assert "get" in schema["paths"]["/v1/health"]
    assert "post" in schema["paths"]["/v1/recognize"]
