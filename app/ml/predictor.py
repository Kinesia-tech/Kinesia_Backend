"""Predictor de señas.

Este módulo define el contrato (`Predictor`) que consume el endpoint de reconocimiento,
de modo que el modelo real de ML pueda enchufarse sin tocar la capa HTTP.

- `StubPredictor`: implementación base determinista (mismo input -> misma predicción).
  Sirve para desarrollar y probar el flujo end-to-end antes de tener modelo entrenado.
- `ModelPredictor`: carga un modelo ONNX exportado y una lista de etiquetas (JSON) y
  ejecuta inferencia real sobre los puntos normalizados de la mano.
"""

from __future__ import annotations

import hashlib
import json
import re
import unicodedata
from collections.abc import Sequence
from pathlib import Path
from typing import Protocol

from app.ml.labels import BASIC_LEVEL_LABELS
from app.schemas.recognize import FeedbackCode, HandLandmark

UNKNOWN_SLUG = "desconocido"
# Confianza mínima para considerar "buena" una predicción correcta.
LOW_CONFIDENCE_THRESHOLD = 0.5

# Catálogo de señas base (palabras) usado por el stub y como referencia.
WORD_CATALOG: tuple[str, ...] = (
    "hola",
    "gracias",
    "si",
    "no",
    "por-favor",
    "te-quiero",
    "ayuda",
    "agua",
)

# Catálogo completo conocido por la API (palabras + nivel básico).
SIGN_CATALOG: tuple[str, ...] = WORD_CATALOG + BASIC_LEVEL_LABELS

# Vector de entrada del modelo: 2 manos * 21 puntos * 3 coordenadas.
HANDS_MAX = 2
POINTS_PER_HAND = 21
COORDS_PER_POINT = 3
FEATURES_PER_HAND = POINTS_PER_HAND * COORDS_PER_POINT  # 63
INPUT_FEATURES = HANDS_MAX * FEATURES_PER_HAND  # 126


class Predictor(Protocol):
    """Contrato que debe cumplir cualquier predictor de señas."""

    def predict(self, hands: Sequence[Sequence[HandLandmark]]) -> tuple[str, float]:
        """Devuelve (slug de la seña predicha, confianza entre 0 y 1)."""
        ...


def to_slug(text: str) -> str:
    """Convierte un texto en slug: minúsculas, sin acentos y con guiones.

    "Seña" -> "sena", "Por Favor" -> "por-favor".
    """
    ascii_text = unicodedata.normalize("NFKD", text).encode("ascii", "ignore").decode("ascii")
    return re.sub(r"[^a-z0-9]+", "-", ascii_text.lower()).strip("-")


def resolve_feedback_code(
    predicted_slug: str,
    is_match: bool,
    confidence: float,
) -> FeedbackCode:
    """Traduce el resultado de la predicción en el código de feedback para el frontend."""
    if predicted_slug == UNKNOWN_SLUG:
        return "unknown_sign"
    if not is_match:
        return "no_match"
    if confidence < LOW_CONFIDENCE_THRESHOLD:
        return "low_confidence"
    return "ok"


def hands_to_feature_vector(hands: Sequence[Sequence[HandLandmark]]) -> list[float]:
    """Convierte 1-2 manos normalizadas en un vector fijo de 126 floats.

    Orden: mano 0 (21 puntos x,y,z) + mano 1 (21 puntos x,y,z). Si solo hay una
    mano, la segunda se rellena con ceros. Esto mantiene un tamaño de entrada
    estable para el modelo.
    """
    vector: list[float] = []
    for hand_index in range(HANDS_MAX):
        if hand_index < len(hands):
            hand = hands[hand_index]
            for point in hand:
                vector.extend((float(point.x), float(point.y), float(point.z)))
            # Si una mano llegara con menos puntos, se rellena (defensivo).
            missing = FEATURES_PER_HAND - len(hand) * COORDS_PER_POINT
            if missing > 0:
                vector.extend([0.0] * missing)
        else:
            vector.extend([0.0] * FEATURES_PER_HAND)
    return vector[:INPUT_FEATURES]


class StubPredictor:
    """Predictor base determinista y sin modelo.

    Convierte la geometría de la(s) mano(s) en una huella estable (hash de
    coordenadas redondeadas) y a partir de ella elige un slug del catálogo y una
    confianza fija en el rango [0.30, 0.60]. Es un marcador de posición: NO
    clasifica de verdad, pero mantiene la API funcional y testeable mientras se
    entrena el modelo.
    """

    MIN_CONFIDENCE = 0.30
    MAX_CONFIDENCE = 0.60

    def predict(self, hands: Sequence[Sequence[HandLandmark]]) -> tuple[str, float]:
        fingerprint = ",".join(
            f"{point.x:.3f},{point.y:.3f},{point.z:.3f}" for hand in hands for point in hand
        )
        # sha256 (en vez de hash()) para que la predicción sea estable entre procesos.
        digest = int(hashlib.sha256(fingerprint.encode()).hexdigest()[:8], 16)
        slug = SIGN_CATALOG[digest % len(SIGN_CATALOG)]
        span = self.MAX_CONFIDENCE - self.MIN_CONFIDENCE
        confidence = self.MIN_CONFIDENCE + span * ((digest >> 8) % 1000) / 1000
        return slug, round(confidence, 3)


class ModelPredictor:
    """Predictor real basado en un modelo ONNX.

    Carga un archivo `.onnx` (exportado por el script de entrenamiento) y un
    `labels.json` con los slugs en el mismo orden de las clases del modelo.
    """

    def __init__(self, model_path: str | None = None, labels_path: str | None = None) -> None:
        self.model_path = model_path
        self.labels_path = labels_path
        self._session: object | None = None
        self._input_name: str | None = None
        self._labels: list[str] = []

    def load(self) -> None:
        """Carga el modelo ONNX y las etiquetas.

        Lanza FileNotFoundError si falta la ruta o los archivos no existen.
        Lanza RuntimeError si el artefacto es inválido.
        """
        if not self.model_path:
            raise FileNotFoundError("Ruta del modelo no configurada (MODEL_PATH).")
        model_file = Path(self.model_path)
        if not model_file.is_file():
            raise FileNotFoundError(f"Modelo no disponible: {model_file}")

        labels = self._load_labels(model_file)
        session, input_name = self._load_session(model_file)

        self._labels = labels
        self._session = session
        self._input_name = input_name

    def _load_labels(self, model_file: Path) -> list[str]:
        labels_file = (
            Path(self.labels_path) if self.labels_path else model_file.with_name("labels.json")
        )
        if not labels_file.is_file():
            raise FileNotFoundError(f"Archivo de etiquetas no disponible: {labels_file}")
        data = json.loads(labels_file.read_text(encoding="utf-8"))
        if (
            not isinstance(data, list)
            or not data
            or not all(isinstance(item, str) for item in data)
        ):
            raise RuntimeError(f"Formato inválido de etiquetas en {labels_file}")
        return data

    def _load_session(self, model_file: Path) -> tuple[object, str]:
        try:
            import onnxruntime as ort  # type: ignore[import-not-found]
        except ImportError as exc:  # pragma: no cover - depende del entorno
            raise RuntimeError(
                "onnxruntime no está instalado. Instala las dependencias de runtime."
            ) from exc

        session = ort.InferenceSession(str(model_file), providers=["CPUExecutionProvider"])
        input_name = session.get_inputs()[0].name
        return session, input_name

    @property
    def is_loaded(self) -> bool:
        return self._session is not None and self._input_name is not None and bool(self._labels)

    @property
    def labels(self) -> list[str]:
        return list(self._labels)

    def predict(self, hands: Sequence[Sequence[HandLandmark]]) -> tuple[str, float]:
        if not self.is_loaded:
            return UNKNOWN_SLUG, 0.0

        import numpy as np  # type: ignore[import-not-found]

        vector = hands_to_feature_vector(hands)
        x = np.array([vector], dtype=np.float32)
        assert self._session is not None
        assert self._input_name is not None
        outputs = self._session.run(None, {self._input_name: x})

        result = self._interpret_outputs(outputs)
        if result is not None:
            slug, confidence = result
            return slug, round(confidence, 6)

        return UNKNOWN_SLUG, 0.0

    def _interpret_outputs(self, outputs: list[object]) -> tuple[str, float] | None:
        """Interpreta las salidas del modelo ONNX (slugs + probabilidades).

        Soporta los formatos generados por skl2onnx:
        - `[label, probabilities]`: etiqueta predicha y vector de probabilidades
          (o lista de dicts clase->probabilidad).
        - `[probabilities]`: solo vector de probabilidades.
        """
        label_index = {slug: idx for idx, slug in enumerate(self._labels)}

        probs: list[float] | None = None
        for out in outputs:
            if isinstance(out, list) and out:
                row = out[0]
                if isinstance(row, dict):
                    # zipmap=True: [{slug: prob, ...}]
                    probs = [float(row.get(slug, 0.0)) for slug in self._labels]
                    break
                if isinstance(row, (list, tuple)) and len(row) == len(self._labels):
                    probs = [float(value) for value in row]
                    break
            elif hasattr(out, "tolist"):
                converted = out.tolist()
                if isinstance(converted, list) and converted:
                    row = converted[0] if isinstance(converted[0], list) else converted
                    if isinstance(row, dict):
                        probs = [float(row.get(slug, 0.0)) for slug in self._labels]
                        break
                    if isinstance(row, list) and len(row) == len(self._labels):
                        probs = [float(value) for value in row]
                        break

        if probs is None:
            return None

        best_index = max(range(len(probs)), key=lambda i: probs[i])
        slug = self._labels[best_index]
        confidence = probs[best_index]

        # Si la salida de etiqueta existe, úsala para validar el orden de clases.
        if outputs and isinstance(outputs[0], list) and outputs[0]:
            predicted_label = outputs[0][0]
            if isinstance(predicted_label, (str, bytes)):
                if isinstance(predicted_label, bytes):
                    predicted_label = predicted_label.decode("utf-8")
                if predicted_label in label_index:
                    slug = str(predicted_label)
                    confidence = probs[label_index[predicted_label]]

        return slug, confidence


_MODEL_CACHE: dict[tuple[str, str, str], ModelPredictor] = {}


def get_model_predictor(model_path: str, labels_path: str) -> ModelPredictor:
    """Devuelve un ModelPredictor cargado (cacheado por ruta).

    Si el modelo no puede cargarse, devuelve una instancia no cargada (que
    responderá `desconocido`) para no tumbar la API; el error se hace explícito
    cuando se llama a `load()` directamente.
    """
    key = ("model", model_path, labels_path)
    cached = _MODEL_CACHE.get(key)
    if cached is not None:
        return cached

    predictor = ModelPredictor(model_path=model_path, labels_path=labels_path)
    try:
        predictor.load()
    except FileNotFoundError:
        # Sin artefacto: se deja no cargado (comportamiento seguro/esperado).
        pass
    _MODEL_CACHE[key] = predictor
    return predictor


def clear_model_cache() -> None:
    """Limpia la caché de modelos (útil en tests)."""
    _MODEL_CACHE.clear()


def get_predictor(
    name: str = "stub",
    model_path: str | None = None,
    labels_path: str | None = None,
) -> Predictor:
    """Fabrica el predictor según la configuración (`PREDICTOR=stub|model`)."""
    if name == "model":
        if model_path:
            return get_model_predictor(model_path, labels_path or "")
        return ModelPredictor()
    return StubPredictor()
