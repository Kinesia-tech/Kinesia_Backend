"""Tests del POST /v1/recognize: formatos JSON de entrada/salida y rechazo limpio."""

from collections.abc import Iterator

import pytest
from fastapi.testclient import TestClient
from httpx import Response

from app.core.config import get_settings
from app.main import app
from app.ml.predictor import SIGN_CATALOG
from app.schemas.recognize import (
    HAND_POINTS_COUNT,
    MAX_HANDS,
    FeedbackCode,
)

TEST_INTERNAL_KEY = "test-internal-key"
FEEDBACK_CODES: set[str] = {"ok", "low_confidence", "unknown_sign", "no_match"}

client = TestClient(app)


@pytest.fixture(autouse=True)
def _internal_key(monkeypatch: pytest.MonkeyPatch) -> Iterator[None]:
    """Fija la clave interna de prueba y limpia la caché de settings tras cada test."""
    monkeypatch.setenv("INTERNAL_API_KEY", TEST_INTERNAL_KEY)
    get_settings.cache_clear()
    yield
    get_settings.cache_clear()


def _hand(count: int = HAND_POINTS_COUNT, offset: int = 0) -> list[dict[str, float]]:
    """Genera una mano con `count` puntos (x, y, z) de ejemplo."""
    return [{"x": (i + offset) / 100, "y": i / 50, "z": i / 200} for i in range(count)]


def _payload(
    target_sign: str = "hola",
    input_type: str = "photo",
    hands: list[list[dict[str, float]]] | None = None,
    **extra: object,
) -> dict:
    body: dict = {
        "target_sign": target_sign,
        "input_type": input_type,
        "hands": hands if hands is not None else [_hand()],
    }
    body.update(extra)
    return body


def _post(payload: dict, key: str | None = TEST_INTERNAL_KEY) -> Response:
    headers = {"X-Internal-API-Key": key} if key is not None else {}
    return client.post("/v1/recognize", json=payload, headers=headers)


def _post_no_body(key: str | None = TEST_INTERNAL_KEY) -> Response:
    headers = {"X-Internal-API-Key": key} if key is not None else {}
    return client.post("/v1/recognize", headers=headers)


# --------------------------------------------------------------------------- #
# Escenario 1: respuesta clara al enviar puntos de la mano
# --------------------------------------------------------------------------- #
def test_recognize_returns_the_documented_response_fields() -> None:
    response = _post(_payload())

    assert response.status_code == 200
    body = response.json()
    assert set(body) == {
        "predicted_slug",
        "confidence",
        "is_match",
        "feedback_code",
        "latency_ms",
    }
    assert isinstance(body["predicted_slug"], str) and body["predicted_slug"]
    assert 0.0 <= body["confidence"] <= 1.0
    assert isinstance(body["is_match"], bool)
    assert body["feedback_code"] in FEEDBACK_CODES
    assert body["latency_ms"] >= 0.0


def test_recognize_accepts_a_fixed_photo() -> None:
    response = _post(_payload(input_type="photo"))

    assert response.status_code == 200


def test_recognize_accepts_a_sequence_of_frames() -> None:
    response = _post(_payload(input_type="sequence"))

    assert response.status_code == 200


def test_input_type_defaults_to_photo_when_absent() -> None:
    payload = _payload()
    payload.pop("input_type")

    response = _post(payload)

    assert response.status_code == 200


def test_recognize_accepts_one_or_two_hands() -> None:
    one_hand = _post(_payload(hands=[_hand()]))
    two_hands = _post(_payload(hands=[_hand(), _hand(offset=50)]))

    assert one_hand.status_code == 200
    assert two_hands.status_code == 200
    assert one_hand.json()["predicted_slug"]
    assert two_hands.json()["predicted_slug"]


def test_recognize_is_deterministic_for_the_same_points() -> None:
    first = _post(_payload()).json()
    second = _post(_payload()).json()

    # La predicción debe ser idéntica; solo la latencia (latency_ms) puede variar.
    first.pop("latency_ms")
    second.pop("latency_ms")
    assert first == second


def test_is_match_true_and_feedback_ok_when_target_equals_prediction() -> None:
    predicted = _post(_payload()).json()["predicted_slug"]

    body = _post(_payload(target_sign=predicted)).json()

    assert body["is_match"] is True
    assert body["feedback_code"] in {"ok", "low_confidence"}


def test_is_match_false_and_feedback_no_match_when_target_differs() -> None:
    predicted = _post(_payload()).json()["predicted_slug"]
    other = "seña que no coincide"
    if other == predicted:
        pytest.skip("La seña generada coincide por casualidad con la esperada.")

    body = _post(_payload(target_sign=other)).json()

    assert body["is_match"] is False
    assert body["feedback_code"] == "no_match"


def test_target_sign_is_compared_as_slug() -> None:
    """ "Por Favor" y "por-favor" deben considerar la misma seña."""
    predicted = _post(_payload()).json()["predicted_slug"]
    spaced = predicted.replace("-", " ").upper()

    body = _post(_payload(target_sign=spaced)).json()

    assert body["is_match"] is True


def test_feedback_unknown_sign_when_no_model_is_loaded(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    """Con PREDICTOR=model (sin artefacto) el código de feedback es unknown_sign."""
    monkeypatch.setenv("PREDICTOR", "model")
    get_settings.cache_clear()

    body = _post(_payload()).json()

    assert body["predicted_slug"] == "desconocido"
    assert body["is_match"] is False
    assert body["feedback_code"] == "unknown_sign"


# --------------------------------------------------------------------------- #
# Escenario 2: rechazo limpio de peticiones malas o sin permiso
# --------------------------------------------------------------------------- #
def test_missing_internal_key_is_rejected_with_401() -> None:
    assert _post(_payload(), key=None).status_code == 401


def test_wrong_internal_key_is_rejected_with_401() -> None:
    assert _post(_payload(), key="clave-incorrecta").status_code == 401


def test_rejected_requests_do_not_leak_the_expected_key() -> None:
    response = _post(_payload(), key="clave-incorrecta")

    assert TEST_INTERNAL_KEY not in response.text


def test_missing_target_sign_returns_422_and_names_the_field() -> None:
    """La HU pide ver, desde /docs, qué campo faltó."""
    payload = _payload()
    payload.pop("target_sign")

    response = _post(payload)

    assert response.status_code == 422
    detail = response.json()["detail"]
    assert detail[0]["loc"] == ["body", "target_sign"]
    assert "required" in detail[0]["msg"].lower()


def test_missing_hands_returns_422_and_names_the_field() -> None:
    payload = _payload()
    payload.pop("hands")

    response = _post(payload)

    assert response.status_code == 422
    assert response.json()["detail"][0]["loc"] == ["body", "hands"]


def test_empty_body_returns_422_listing_missing_fields() -> None:
    response = _post({})

    assert response.status_code == 422
    missing = {item["loc"][-1] for item in response.json()["detail"]}
    assert {"target_sign", "hands"} <= missing


def test_request_without_body_is_rejected_with_422() -> None:
    assert _post_no_body().status_code == 422


def test_fewer_than_21_points_is_rejected_with_422() -> None:
    response = _post(_payload(hands=[_hand(HAND_POINTS_COUNT - 1)]))

    assert response.status_code == 422
    assert "hands[0]" in response.text


def test_more_than_21_points_is_rejected_with_422() -> None:
    response = _post(_payload(hands=[_hand(HAND_POINTS_COUNT + 1)]))

    assert response.status_code == 422


def test_second_hand_with_wrong_point_count_is_rejected_with_422() -> None:
    response = _post(_payload(hands=[_hand(), _hand(HAND_POINTS_COUNT - 3)]))

    assert response.status_code == 422
    assert "hands[1]" in response.text


def test_empty_hands_list_is_rejected_with_422() -> None:
    assert _post(_payload(hands=[])).status_code == 422


def test_more_than_two_hands_is_rejected_with_422() -> None:
    hands = [_hand() for _ in range(MAX_HANDS + 1)]

    assert _post(_payload(hands=hands)).status_code == 422


def test_invalid_input_type_is_rejected_with_422() -> None:
    response = _post(_payload(input_type="video"))

    assert response.status_code == 422
    assert response.json()["detail"][0]["loc"] == ["body", "input_type"]


def test_invalid_coordinate_is_rejected_with_422() -> None:
    hands = [_hand()]
    hands[0][0] = {"x": "no-numerico", "y": 0.0, "z": 0.0}

    assert _post(_payload(hands=hands)).status_code == 422


def test_rejections_never_return_500() -> None:
    """Ningún request inválido debe tumbar el servicio (siempre 401/422, nunca 5xx)."""
    bad_requests = [
        {},
        {"target_sign": "", "hands": [_hand()]},
        {"target_sign": "hola", "hands": []},
        {"target_sign": "hola", "hands": [_hand(5)]},
        {"target_sign": "hola", "hands": [[{"x": 1, "y": 2}] * HAND_POINTS_COUNT]},
        {"target_sign": "hola", "input_type": "video", "hands": [_hand()]},
        {"target_sign": "hola", "hands": [[{"x": 0.4, "y": 0.5, "z": 0.1}] * HAND_POINTS_COUNT]},
        {"target_sign": "hola", "hands": [_hand()], "extra": True},
    ]

    for payload in bad_requests:
        response = _post(payload)
        assert response.status_code == 422, payload


def test_feedback_code_type_is_restricted_to_the_documented_values() -> None:
    """Comprueba en OpenAPI que feedback_code es el Literal documentado."""
    schema = client.get("/openapi.json").json()
    feedback = schema["components"]["schemas"]["RecognizeResponse"]["properties"]["feedback_code"]

    assert set(feedback["enum"]) == FEEDBACK_CODES
    assert FeedbackCode  # existe y es exportable desde app.schemas


# --------------------------------------------------------------------------- #
# Escenario 3: la ruta pasa por la función de ajuste de puntos (Scrum 62)
# --------------------------------------------------------------------------- #
def _mediapipe_hand() -> list[dict[str, float]]:
    """21 puntos con valores típicos de MediaPipe, como los que manda Postman."""
    return [
        {
            "x": 0.5123 + 0.011 * index + 0.003 * (index % 4),
            "y": 0.7341 - 0.019 * index,
            "z": -0.021 - 0.005 * index,
        }
        for index in range(HAND_POINTS_COUNT)
    ]


def _without_latency(body: dict) -> dict:
    return {key: value for key, value in body.items() if key != "latency_ms"}


def test_recognize_returns_200_and_the_full_json_for_21_test_points() -> None:
    """Lo que pide la historia: 21 puntos desde Postman -> 200 OK con el JSON completo."""
    response = _post(_payload(hands=[_mediapipe_hand()]))

    assert response.status_code == 200
    body = response.json()
    assert set(body) == {
        "predicted_slug",
        "confidence",
        "is_match",
        "feedback_code",
        "latency_ms",
    }
    assert body["predicted_slug"] in {"desconocido", *SIGN_CATALOG}
    assert 0.0 <= body["confidence"] <= 1.0
    assert isinstance(body["is_match"], bool)
    assert body["feedback_code"] in FEEDBACK_CODES
    assert body["latency_ms"] >= 0.0


def test_the_same_hand_gives_the_same_answer_wherever_it_is_on_screen() -> None:
    """Al mover la mano a otro lado de la pantalla la predicción no cambia."""
    original = _post(_payload(hands=[_hand()])).json()
    moved = _post(_payload(hands=[_hand(offset=50)])).json()  # +0.5 en x

    assert _without_latency(moved) == _without_latency(original)


def test_the_same_hand_gives_the_same_answer_when_it_is_farther_away() -> None:
    """Al alejar la mano (0.4 de su tamaño) la predicción no cambia."""
    original = _post(_payload(hands=[_hand()])).json()
    far_away = [
        [{"x": point["x"] * 0.4, "y": point["y"] * 0.4, "z": point["z"] * 0.4} for point in _hand()]
    ]

    assert _without_latency(_post(_payload(hands=far_away)).json()) == _without_latency(original)


def test_degenerate_hand_returns_422_instead_of_500() -> None:
    """Sin tamaño no se puede ajustar: 422 con el motivo, jamás un 500."""
    collapsed = [{"x": 0.4, "y": 0.5, "z": 0.1}] * HAND_POINTS_COUNT

    response = _post(_payload(hands=[collapsed]))

    assert response.status_code == 422
    assert "Tamaño de mano nulo" in response.json()["detail"]
