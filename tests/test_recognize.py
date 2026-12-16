"""Tests de HU-04: POST /v1/recognize (respuesta clara y rechazo limpio)."""

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from httpx import Response

from app.core.config import get_settings
from app.main import app
from app.schemas.recognize import HAND_POINTS_COUNT

TEST_INTERNAL_KEY = "test-internal-key"

client = TestClient(app)


@pytest.fixture(autouse=True)
def _internal_key(monkeypatch: pytest.MonkeyPatch) -> Iterator[None]:
    """Fija la clave interna de prueba y limpia la caché de settings tras cada test."""
    monkeypatch.setenv("INTERNAL_API_KEY", TEST_INTERNAL_KEY)
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def _points(count: int = HAND_POINTS_COUNT) -> list[dict[str, float]]:
    """Genera `count` puntos (x, y, z) de ejemplo."""
    return [{"x": i / 100, "y": i / 50, "z": i / 200} for i in range(count)]


def _payload(points: list[dict[str, float]] | None = None) -> dict:
    return {"expected_sign": "hola", "points": points if points is not None else _points()}


def _post(payload: dict, key: str | None = TEST_INTERNAL_KEY) -> Response:
    headers = {"X-Internal-Key": key} if key is not None else {}
    return client.post("/v1/recognize", json=payload, headers=headers)


# --------------------------------------------------------------------------- #
# Escenario 1: respuesta clara al enviar puntos de la mano
# --------------------------------------------------------------------------- #
def test_recognize_returns_prediction_with_confidence_and_timing() -> None:
    response = _post(_payload())

    assert response.status_code == 200
    body = response.json()
    assert set(body) == {"predicted_sign", "confidence", "is_match", "elapsed_ms"}
    assert isinstance(body["predicted_sign"], str) and body["predicted_sign"]
    assert 0.0 <= body["confidence"] <= 1.0
    assert isinstance(body["is_match"], bool)
    assert body["elapsed_ms"] >= 0.0


def test_recognize_is_deterministic_for_the_same_points() -> None:
    first = _post(_payload()).json()
    second = _post(_payload()).json()

    # La predicción debe ser idéntica; solo la latencia (elapsed_ms) puede variar.
    first.pop("elapsed_ms")
    second.pop("elapsed_ms")
    assert first == second


def test_recognize_is_match_true_when_prediction_matches_expected() -> None:
    # El stub es determinista: consultamos qué seña produce y la usamos como esperada.
    predicted = _post(_payload()).json()["predicted_sign"]
    response = _post(_payload() | {"expected_sign": predicted})

    assert response.status_code == 200
    assert response.json()["is_match"] is True


def test_recognize_is_match_false_when_signs_differ() -> None:
    predicted = _post(_payload()).json()["predicted_sign"]
    other = "seña que no coincide"
    if other.strip().lower() == predicted:
        pytest.skip("La seña generada coincide por casualidad con la esperada.")

    response = _post(_payload() | {"expected_sign": other})

    assert response.status_code == 200
    assert response.json()["is_match"] is False


# --------------------------------------------------------------------------- #
# Escenario 2: rechazo limpio de peticiones malas o sin permiso
# --------------------------------------------------------------------------- #
def test_missing_internal_key_is_rejected_with_401() -> None:
    response = _post(_payload(), key=None)

    assert response.status_code == 401


def test_wrong_internal_key_is_rejected_with_401() -> None:
    response = _post(_payload(), key="clave-incorrecta")

    assert response.status_code == 401


def test_rejected_requests_do_not_leak_the_expected_key() -> None:
    response = _post(_payload(), key="clave-incorrecta")

    assert TEST_INTERNAL_KEY not in response.text


def test_fewer_than_21_points_is_rejected_with_422() -> None:
    response = _post(_payload(_points(HAND_POINTS_COUNT - 1)))

    assert response.status_code == 422


def test_more_than_21_points_is_rejected_with_422() -> None:
    response = _post(_payload(_points(HAND_POINTS_COUNT + 1)))

    assert response.status_code == 422


def test_missing_points_is_rejected_with_422() -> None:
    response = _post({"expected_sign": "hola"})

    assert response.status_code == 422


def test_missing_expected_sign_is_rejected_with_422() -> None:
    response = _post({"points": _points()})

    assert response.status_code == 422


def test_invalid_coordinate_is_rejected_with_422() -> None:
    points = _points()
    points[0] = {"x": "no-numerico", "y": 0.0, "z": 0.0}
    response = _post(_payload(points))

    assert response.status_code == 422


def test_empty_body_is_rejected_with_422() -> None:
    response = client.post(
        "/v1/recognize",
        json={},
        headers={"X-Internal-Key": TEST_INTERNAL_KEY},
    )

    assert response.status_code == 422


def test_request_without_body_is_rejected_with_422() -> None:
    response = client.post(
        "/v1/recognize",
        headers={"X-Internal-Key": TEST_INTERNAL_KEY},
    )

    assert response.status_code == 422


def test_rejections_never_return_500() -> None:
    """Ningún request inválido debe tumbar el servicio (siempre 401/422, nunca 5xx)."""
    bad_requests = [
        {},
        {"expected_sign": "", "points": _points()},
        {"expected_sign": "hola", "points": []},
        {"expected_sign": "hola", "points": _points(5)},
        {"expected_sign": "hola", "points": [{"x": 1, "y": 2}] * 21},
    ]

    for payload in bad_requests:
        response = client.post(
            "/v1/recognize",
            json=payload,
            headers={"X-Internal-Key": TEST_INTERNAL_KEY},
        )
        assert response.status_code == 422, payload
