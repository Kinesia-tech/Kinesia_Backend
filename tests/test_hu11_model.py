"""Tests del modelo real de HU-11: catálogo, vector, ONNX y FastAPI.

Verifica los dos criterios de aceptación sobre un dataset sintético de humo:
1. Precisión >= 85% con exportación de `.onnx` + `labels.json`.
2. FastAPI carga el modelo al arrancar y predice en < 0.15 s indicando seña y
   si coincide con la pedida.

El dataset sintético SOLO valida el pipeline; para el criterio real se debe
entrenar con datos capturados (`scripts/collect_landmarks.py`).
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

import pytest

from app.core.config import DEFAULT_LABELS_PATH, DEFAULT_MODEL_PATH, get_settings
from app.ml.labels import BASIC_LEVEL_LABELS, is_basic_level_label
from app.ml.predictor import (
    INPUT_FEATURES,
    UNKNOWN_SLUG,
    ModelPredictor,
    clear_model_cache,
    hands_to_feature_vector,
)
from app.schemas.recognize import HAND_POINTS_COUNT, HandLandmark

SCRIPTS_DIR = Path(__file__).resolve().parent.parent / "scripts"
sys.path.insert(0, str(SCRIPTS_DIR))


def _hand_landmarks() -> list[HandLandmark]:
    return [HandLandmark(x=i / 100, y=-i / 50, z=i / 200) for i in range(HAND_POINTS_COUNT)]


def test_basic_level_catalog_has_alphabet_and_numbers_0_to_10() -> None:
    assert len(BASIC_LEVEL_LABELS) == 38  # 27 letras (con Ñ) + 11 números
    assert "letra-a" in BASIC_LEVEL_LABELS
    assert "letra-enie" in BASIC_LEVEL_LABELS
    assert "letra-z" in BASIC_LEVEL_LABELS
    assert "numero-0" in BASIC_LEVEL_LABELS
    assert "numero-10" in BASIC_LEVEL_LABELS
    assert is_basic_level_label("numero-5") is True
    assert is_basic_level_label("hola") is False


def test_settings_default_model_and_labels_paths() -> None:
    settings = get_settings()
    assert settings.model_path == DEFAULT_MODEL_PATH
    assert settings.labels_path == DEFAULT_LABELS_PATH


def test_feature_vector_has_fixed_size_and_pads_second_hand() -> None:
    hand = _hand_landmarks()
    one_hand = hands_to_feature_vector([hand])
    two_hands = hands_to_feature_vector([hand, hand])

    assert len(one_hand) == INPUT_FEATURES == 126
    assert len(two_hands) == 126
    assert one_hand[:63] == two_hands[:63]
    assert one_hand[63:] == [0.0] * 63
    assert two_hands[63:126] == one_hand[:63]


def test_model_predictor_predicts_unknown_when_not_loaded() -> None:
    predictor = ModelPredictor(model_path="/no/existe/modelo.onnx")
    assert predictor.is_loaded is False
    assert predictor.predict([_hand_landmarks()]) == (UNKNOWN_SLUG, 0.0)


def test_missing_labels_file_fails_loudly(tmp_path: Path) -> None:
    onnx = pytest.importorskip("onnx")
    import numpy as np
    from skl2onnx import convert_sklearn
    from skl2onnx.common.data_types import FloatTensorType
    from sklearn.linear_model import LogisticRegression

    x = np.zeros((4, INPUT_FEATURES))
    x[2:, 0] = 1.0
    model = LogisticRegression().fit(x, ["letra-a", "letra-a", "letra-b", "letra-b"])
    onnx_model = convert_sklearn(
        model, initial_types=[("float_input", FloatTensorType([None, INPUT_FEATURES]))]
    )
    model_file = tmp_path / "model.onnx"
    model_file.write_bytes(onnx_model.SerializeToString())

    predictor = ModelPredictor(model_path=str(model_file))
    with pytest.raises(FileNotFoundError, match="etiquetas"):
        predictor.load()
    assert onnx.__version__  # dependencia disponible


def test_hu11_end_to_end_train_export_and_fastapi(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Entrena, exporta ONNX + labels y valida precisión y latencia en FastAPI."""
    pytest.importorskip("onnxruntime")
    pytest.importorskip("skl2onnx")

    from fastapi.testclient import TestClient

    from scripts.generate_synthetic_samples import main as generate_samples
    from scripts.train_model import main as train_model

    smoke = tmp_path / "smoke"
    monkeypatch.setattr(sys, "argv", ["generate_synthetic_samples.py", "--out", str(smoke)])
    assert generate_samples() == 0

    model_out = tmp_path / "models" / "sign_model.onnx"
    monkeypatch.setattr(
        sys,
        "argv",
        [
            "train_model.py",
            "--data",
            str(smoke / "train.jsonl"),
            "--test-data",
            str(smoke / "test.jsonl"),
            "--model-out",
            str(model_out),
            "--noise",
            "0.01",
        ],
    )
    assert train_model() == 0

    # Criterio 1: artefactos exportados y precisión >= 85%.
    assert model_out.is_file()
    labels_file = model_out.with_name("labels.json")
    assert labels_file.is_file()
    labels = json.loads(labels_file.read_text(encoding="utf-8"))
    assert len(labels) == 38
    metrics = json.loads(model_out.with_name("metrics.json").read_text(encoding="utf-8"))
    assert metrics["accuracy"] >= 0.85
    assert metrics["classes"] == labels

    # Criterio 2: FastAPI carga el modelo al arrancar y responde en < 0.15 s.
    monkeypatch.setenv("PREDICTOR", "model")
    monkeypatch.setenv("MODEL_PATH", str(model_out))
    monkeypatch.setenv("LABELS_PATH", str(labels_file))
    monkeypatch.setenv("INTERNAL_API_KEY", "test-internal-key")
    get_settings.cache_clear()
    clear_model_cache()

    from app.main import app

    rows = [
        json.loads(line)
        for line in (smoke / "test.jsonl").read_text(encoding="utf-8").splitlines()
        if line.strip()
    ]
    headers = {"X-Internal-API-Key": "test-internal-key"}
    with TestClient(app) as client:
        loaded = getattr(app.state, "predictor", None)
        assert isinstance(loaded, ModelPredictor) and loaded.is_loaded

        hits = 0
        for row in rows:
            response = client.post(
                "/v1/recognize",
                json={"target_sign": row["label"], "hands": row["hands"]},
                headers=headers,
            )
            assert response.status_code == 200
            body = response.json()
            assert body["predicted_slug"] in labels
            assert body["latency_ms"] < 150
            assert body["is_match"] == (body["predicted_slug"] == row["label"])
            hits += body["is_match"] and body["feedback_code"] == "ok"
        assert hits / len(rows) >= 0.85

    clear_model_cache()
    get_settings.cache_clear()
