"""Predictor de señas.

Este módulo define el contrato (`Predictor`) que consume el endpoint de reconocimiento,
de modo que el modelo real de ML pueda enchufarse más tarde sin tocar la capa HTTP.

- `StubPredictor`: implementación base determinista (mismo input -> misma predicción).
  Sirve para desarrollar y probar el flujo end-to-end antes de tener modelo entrenado.
- `ModelPredictor`: reservado para el modelo real; devuelve `UNKNOWN_SIGN` mientras
  no se haya cargado un modelo.
"""

import hashlib
from collections.abc import Sequence
from typing import Protocol

from app.schemas.recognize import Point3D

UNKNOWN_SIGN = "desconocido"

# Catálogo de señas del proyecto (se ampliará con el dataset real).
SIGN_CATALOG: tuple[str, ...] = (
    "hola",
    "gracias",
    "si",
    "no",
    "por favor",
    "te quiero",
    "ayuda",
    "agua",
)


class Predictor(Protocol):
    """Contrato que debe cumplir cualquier predictor de señas."""

    def predict(self, points: Sequence[Point3D]) -> tuple[str, float]:
        """Devuelve (seña predicha, confianza entre 0 y 1)."""
        ...


def normalize_sign(sign: str) -> str:
    """Normaliza una seña para comparar de forma robusta (espacios y mayúsculas)."""
    return " ".join(sign.strip().lower().split())


class StubPredictor:
    """Predictor base determinista y sin modelo.

    Convierte la geometría de la mano en una huella estable (hash de coordenadas
    redondeadas) y a partir de ella elige una seña del catálogo y una confianza
    fija en el rango [0.30, 0.60]. Es un marcador de posición: NO clasifica de
    verdad, pero mantiene la API funcional y testeable mientras se entrena el modelo.
    """

    MIN_CONFIDENCE = 0.30
    MAX_CONFIDENCE = 0.60

    def predict(self, points: Sequence[Point3D]) -> tuple[str, float]:
        fingerprint = ",".join(f"{point.x:.3f},{point.y:.3f},{point.z:.3f}" for point in points)
        # sha256 (en vez de hash()) para que la predicción sea estable entre procesos.
        digest = int(hashlib.sha256(fingerprint.encode()).hexdigest()[:8], 16)
        sign = SIGN_CATALOG[digest % len(SIGN_CATALOG)]
        span = self.MAX_CONFIDENCE - self.MIN_CONFIDENCE
        confidence = self.MIN_CONFIDENCE + span * ((digest >> 8) % 1000) / 1000
        return sign, round(confidence, 3)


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

    def predict(self, points: Sequence[Point3D]) -> tuple[str, float]:
        if not self.is_loaded:
            return UNKNOWN_SIGN, 0.0
        # TODO(HU-XX): ejecutar la inferencia con el modelo cargado.
        return UNKNOWN_SIGN, 0.0


def get_predictor(name: str = "stub") -> Predictor:
    """Fabrica el predictor según la configuración (`PREDICTOR=stub|model`)."""
    if name == "model":
        return ModelPredictor()
    return StubPredictor()
