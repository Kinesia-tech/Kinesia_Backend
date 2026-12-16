"""Esquemas (modelos Pydantic) de la API de reconocimiento de señas."""

from pydantic import BaseModel, Field

# MediaPipe Hands entrega exactamente 21 puntos por mano.
HAND_POINTS_COUNT = 21


class Point3D(BaseModel):
    """Un punto del esqueleto de la mano con sus coordenadas x, y, z."""

    model_config = {"extra": "forbid"}

    x: float
    y: float
    z: float


class RecognizeRequest(BaseModel):
    """Cuerpo del POST /v1/recognize.

    No contiene datos personales: solo la seña esperada y la geometría de la mano.
    """

    model_config = {"extra": "forbid"}

    expected_sign: str = Field(
        min_length=1,
        max_length=100,
        description="Seña esperada por el cliente (se compara con la predicha).",
    )
    points: list[Point3D] = Field(
        min_length=HAND_POINTS_COUNT,
        max_length=HAND_POINTS_COUNT,
        description=f"Exactamente {HAND_POINTS_COUNT} puntos (x, y, z) de una mano.",
    )


class RecognizeResponse(BaseModel):
    """Respuesta del reconocimiento: predicción, confianza, acierto y latencia."""

    predicted_sign: str = Field(description="Seña predicha por el servicio.")
    confidence: float = Field(
        ge=0.0,
        le=1.0,
        description="Nivel de confianza de la predicción, entre 0 y 1.",
    )
    is_match: bool = Field(description="True si la seña predicha coincide con la esperada.")
    elapsed_ms: float = Field(ge=0.0, description="Tiempo de predicción en milisegundos.")
