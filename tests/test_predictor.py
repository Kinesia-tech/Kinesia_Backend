"""Tests unitarios del predictor y de las utilidades de formato (slug, feedback)."""

import pytest

from app.ml.predictor import (
    LOW_CONFIDENCE_THRESHOLD,
    SIGN_CATALOG,
    UNKNOWN_SLUG,
    ModelPredictor,
    StubPredictor,
    get_predictor,
    resolve_feedback_code,
    to_slug,
)
from app.schemas.recognize import HAND_POINTS_COUNT, HandLandmark


def _hand(count: int = HAND_POINTS_COUNT) -> list[HandLandmark]:
    return [HandLandmark(x=i / 100, y=i / 50, z=i / 200) for i in range(count)]


def test_stub_predictor_returns_slug_within_confidence_range() -> None:
    slug, confidence = StubPredictor().predict([_hand()])

    assert slug in SIGN_CATALOG
    assert 0.0 <= confidence <= 1.0


def test_stub_predictor_is_deterministic() -> None:
    hands = [_hand()]

    assert StubPredictor().predict(hands) == StubPredictor().predict(hands)


def test_stub_predictor_handles_multiple_hands() -> None:
    slug, confidence = StubPredictor().predict([_hand(), _hand()])

    assert slug in SIGN_CATALOG
    assert 0.0 <= confidence <= 1.0


def test_model_predictor_returns_unknown_until_model_is_loaded() -> None:
    slug, confidence = ModelPredictor().predict([_hand()])

    assert slug == UNKNOWN_SLUG
    assert confidence == 0.0


def test_model_predictor_load_raises_without_path() -> None:
    with pytest.raises(FileNotFoundError):
        ModelPredictor().load()


def test_model_predictor_load_raises_when_artifact_is_missing() -> None:
    with pytest.raises(FileNotFoundError):
        ModelPredictor(model_path="/tmp/modelo-inexistente.onnx").load()


def test_get_predictor_returns_stub_by_default() -> None:
    assert isinstance(get_predictor("stub"), StubPredictor)
    assert isinstance(get_predictor("model"), ModelPredictor)


# --------------------------------------------------------------------------- #
# Formato de los slugs
# --------------------------------------------------------------------------- #
@pytest.mark.parametrize(
    ("text", "expected"),
    [
        ("hola", "hola"),
        ("Por Favor", "por-favor"),
        ("seña", "sena"),
        ("  Te   Quiero  ", "te-quiero"),
        ("¡Gracias!", "gracias"),
        ("", ""),
    ],
)
def test_to_slug_normalizes_any_target_sign(text: str, expected: str) -> None:
    assert to_slug(text) == expected


def test_to_slug_is_idempotent() -> None:
    assert to_slug(to_slug("Por Favor")) == to_slug("Por Favor")


# --------------------------------------------------------------------------- #
# Códigos de feedback (HU-59)
# --------------------------------------------------------------------------- #
def test_feedback_ok_when_match_and_confidence_is_high() -> None:
    assert resolve_feedback_code("hola", True, 0.9) == "ok"


def test_feedback_low_confidence_when_match_but_low_score() -> None:
    assert resolve_feedback_code("hola", True, LOW_CONFIDENCE_THRESHOLD - 0.1) == ("low_confidence")


def test_feedback_no_match_when_target_differs() -> None:
    assert resolve_feedback_code("hola", False, 0.9) == "no_match"


def test_feedback_unknown_sign_has_priority_over_no_match() -> None:
    assert resolve_feedback_code(UNKNOWN_SLUG, False, 0.0) == "unknown_sign"
