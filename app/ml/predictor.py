"""Predictor de señas.

Este módulo define el contrato (`Predictor`) que consume el endpoint de reconocimiento,
de modo que el modelo real de ML pueda enchufarse más tarde sin tocar la capa HTTP.

- `StubPredictor`: implementación base determinista (mismo input -> misma predicción).
  Sirve para desarrollar y probar el flujo end-to-end antes de tener modelo entrenado.
- `ModelPredictor`: reservado para el modelo real; devuelve `UNKNOWN_SLUG` mientras
  no se haya cargado un modelo.
"""

import hashlib
import re
import unicodedata
from collections.abc import Sequence
from typing import Protocol

from app.schemas.recognize import FeedbackCode, HandLandmark

UNKNOWN_SLUG = "desconocido"
# Confianza mínima para considerar "buena" una predicción correcta.
LOW_CONFIDENCE_THRESHOLD = 0.5

# Catálogo de señas del proyecto en formato slug (se ampliará con el dataset real).
SIGN_CATALOG: tuple[str, ...] = (
    "hola",
    "gracias",
    "si",
    "no",
    "por-favor",
    "te-quiero",
    "ayuda",
    "agua",
)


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
    """Reservado para el modelo real de ML.

    Pendiente de HU posteriores: `load()` debe cargar el artefacto entrenado
    (p. ej. un modelo TFLite/ONNX) y `predict()` ejecutar la inferencia.
    Mientras no haya modelo cargado, responde `desconocido` con confianza 0.
    """

    def __init__(self, model_path: str | None = None) -> None:
        self.model_path = model_path
        self._model: object | None = None

    def load(self) -> None:
        """Carga el modelo entrenado. Lanza FileNotFoundError si no existe aún."""
        if not self.model_path:
            raise FileNotFoundError("Ruta del modelo no configurada (MODEL_PATH).")
        # TODO(HU-XX): cargar el artefacto real del modelo aquí.
        raise FileNotFoundError(f"Modelo no disponible todavía: {self.model_path}")

    @property
    def is_loaded(self) -> bool:
        return self._model is not None

    def predict(self, hands: Sequence[Sequence[HandLandmark]]) -> tuple[str, float]:
        if not self.is_loaded:
            return UNKNOWN_SLUG, 0.0
        # TODO(HU-XX): ejecutar la inferencia con el modelo cargado.
        return UNKNOWN_SLUG, 0.0


def get_predictor(name: str = "stub") -> Predictor:
    """Fabrica el predictor según la configuración (`PREDICTOR=stub|model`)."""
    if name == "model":
        return ModelPredictor()
    return StubPredictor()
