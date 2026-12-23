"""Tests de HU-60: clave interna compartida con NestJS + CORS restringido."""

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from app.core.config import (
    CORS_ALLOWED_HEADERS,
    CORS_ALLOWED_METHODS,
    Settings,
    get_settings,
)
from app.core.security import INTERNAL_API_KEY_HEADER
from app.main import app

TEST_INTERNAL_KEY = "test-internal-key"
ALLOWED_ORIGIN = "http://localhost:5173"
UNKNOWN_ORIGIN = "https://evil.example"

client = TestClient(app)

# 21 puntos distintos: la ruta ajusta los puntos (Scrum 61/62) y una mano
# degenerada (21 puntos idénticos, tamaño 0) se responde con 422, no con 200.
VALID_BODY = {
    "target_sign": "hola",
    "input_type": "photo",
    "hands": [
        [
            {"x": 0.1 + index * 0.01, "y": 0.2 + index * 0.02, "z": 0.3 - index * 0.005}
            for index in range(21)
        ]
    ],
}


@pytest.fixture(autouse=True)
def _internal_key(monkeypatch: pytest.MonkeyPatch) -> Iterator[None]:
    monkeypatch.setenv("INTERNAL_API_KEY", TEST_INTERNAL_KEY)
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def _post(headers: dict[str, str]):
    return client.post("/v1/recognize", json=VALID_BODY, headers=headers)


# --------------------------------------------------------------------------- #
# Escenario de la HU: 401 sin header o con clave incorrecta
# --------------------------------------------------------------------------- #
def test_recognize_without_header_returns_401_unauthorized() -> None:
    response = _post({})

    assert response.status_code == 401
    assert response.json() == {"detail": "Clave interna inválida o ausente."}


def test_recognize_with_wrong_key_returns_401_unauthorized() -> None:
    response = _post({INTERNAL_API_KEY_HEADER: "clave-incorrecta"})

    assert response.status_code == 401


def test_recognize_with_valid_key_returns_200() -> None:
    response = _post({INTERNAL_API_KEY_HEADER: TEST_INTERNAL_KEY})

    assert response.status_code == 200
    assert response.json()["predicted_slug"]


def test_recognize_with_empty_key_returns_401() -> None:
    response = _post({INTERNAL_API_KEY_HEADER: ""})

    assert response.status_code == 401


def test_legacy_header_name_is_not_accepted() -> None:
    """Solo se acepta X-Internal-API-Key (HU-60); el nombre viejo queda invalidado."""
    response = _post({"X-Internal-Key": TEST_INTERNAL_KEY})

    assert response.status_code == 401


def test_auth_error_does_not_leak_the_shared_key() -> None:
    response = _post({INTERNAL_API_KEY_HEADER: "clave-incorrecta"})

    assert TEST_INTERNAL_KEY not in response.text
    assert "dev-internal-key-change-me" not in response.text


def test_health_stays_open_without_the_key() -> None:
    """GET /health no requiere clave: es el sondeo de vida del load balancer."""
    assert client.get("/health").status_code == 200


# --------------------------------------------------------------------------- #
# CORS restringido
# --------------------------------------------------------------------------- #
def test_cors_allows_the_configured_origin() -> None:
    response = client.get("/health", headers={"Origin": ALLOWED_ORIGIN})

    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == ALLOWED_ORIGIN


def test_cors_does_not_expose_unknown_origins() -> None:
    response = client.get("/health", headers={"Origin": UNKNOWN_ORIGIN})

    assert response.status_code == 200
    assert "access-control-allow-origin" not in response.headers


def test_cors_does_not_allow_credentials() -> None:
    """Sin cookies: la autenticación es por cabecera, no por credenciales."""
    response = client.get("/health", headers={"Origin": ALLOWED_ORIGIN})

    assert "access-control-allow-credentials" not in response.headers


def test_cors_preflight_allows_origin_method_and_api_key_header() -> None:
    response = client.options(
        "/v1/recognize",
        headers={
            "Origin": ALLOWED_ORIGIN,
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "content-type,x-internal-api-key",
        },
    )

    assert response.status_code == 200
    assert response.headers["access-control-allow-origin"] == ALLOWED_ORIGIN
    assert "POST" in response.headers["access-control-allow-methods"]
    assert "x-internal-api-key" in (response.headers["access-control-allow-headers"].lower())


def test_cors_preflight_rejects_unknown_origin() -> None:
    response = client.options(
        "/v1/recognize",
        headers={
            "Origin": UNKNOWN_ORIGIN,
            "Access-Control-Request-Method": "POST",
        },
    )

    assert response.status_code == 400
    assert "access-control-allow-origin" not in response.headers


def test_cors_preflight_rejects_unsupported_methods() -> None:
    """Solo GET y POST: un preflight con DELETE no está permitido."""
    response = client.options(
        "/v1/recognize",
        headers={
            "Origin": ALLOWED_ORIGIN,
            "Access-Control-Request-Method": "DELETE",
        },
    )

    assert response.status_code == 400


def test_cors_preflight_rejects_unsupported_headers() -> None:
    response = client.options(
        "/v1/recognize",
        headers={
            "Origin": ALLOWED_ORIGIN,
            "Access-Control-Request-Method": "POST",
            "Access-Control-Request-Headers": "x-custom-header",
        },
    )

    assert response.status_code == 400


def test_cors_configuration_is_restricted_by_default() -> None:
    settings = Settings(_env_file=None)

    assert settings.cors_origins_list == [ALLOWED_ORIGIN]
    assert CORS_ALLOWED_METHODS == ["GET", "POST"]
    assert "X-Internal-API-Key" in CORS_ALLOWED_HEADERS


def test_settings_reject_wildcard_origin() -> None:
    with pytest.raises(ValidationError, match="comodín"):
        Settings(cors_origins="*", _env_file=None)


def test_settings_reject_empty_origins() -> None:
    with pytest.raises(ValidationError, match="al menos un origen"):
        Settings(cors_origins=" , ", _env_file=None)
