"""Tests unitarios del predictor (contrato conectable para el modelo real)."""

import pytest

from app.ml.predictor import (
    UNKNOWN_SIGN,
    ModelPredictor,
    StubPredictor,
    get_predictor,
    normalize_sign,
)
from app.schemas.recognize import HAND_POINTS_COUNT, Point3D


def _points(count: int = HAND_POINTS_COUNT) -> list[Point3D]:
    return [Point3D(x=i / 100, y=i / 50, z=i / 200) for i in range(count)]


def test_stub_predictor_returns_sign_within_confidence_range() -> None:
    sign, confidence = StubPredictor().predict(_points())

    assert sign
    assert 0.0 <= confidence <= 1.0


def test_stub_predictor_is_deterministic() -> None:
    points = _points()

    assert StubPredictor().predict(points) == StubPredictor().predict(points)


def test_model_predictor_returns_unknown_until_model_is_loaded() -> None:
    sign, confidence = ModelPredictor().predict(_points())

    assert sign == UNKNOWN_SIGN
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


def test_normalize_sign_ignores_case_and_spaces() -> None:
    assert normalize_sign("  Hola  ") == normalize_sign("hola")
    assert normalize_sign("te   quiero") == normalize_sign("te quiero")
