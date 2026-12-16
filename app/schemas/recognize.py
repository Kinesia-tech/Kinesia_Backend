"""Formatos JSON de entrada y salida del endpoint de reconocimiento (HU-59)."""

from typing import Literal, Self

from pydantic import BaseModel, Field, model_validator

# MediaPipe Hands entrega exactamente 21 puntos por mano.
HAND_POINTS_COUNT = 21
# MediaPipe detecta como máximo 2 manos simultáneas.
MAX_HANDS = 2

# "photo" = foto fija (un solo frame) | "sequence" = secuencia de frames.
InputType = Literal["photo", "sequence"]

# Códigos de retroalimentación que entiende el frontend.
FeedbackCode = Literal["ok", "low_confidence", "unknown_sign", "no_match"]


class HandLandmark(BaseModel):
    """Un punto del esqueleto de la mano con sus coordenadas x, y, z."""

    model_config = {"extra": "forbid"}

    x: float
    y: float
    z: float


class RecognizeRequest(BaseModel):
    """Cuerpo del POST /v1/recognize.

    No contiene datos personales: solo la seña objetivo, el tipo de entrada y la
    geometría de la(s) mano(s).
    """

    model_config = {"extra": "forbid"}

    target_sign: str = Field(
        min_length=1,
        max_length=100,
        description='Seña objetivo que el usuario quiere traducir (slug, p. ej. "por-favor").',
    )
    input_type: InputType = Field(
        default="photo",
        description='"photo" = foto fija, "sequence" = secuencia de frames.',
    )
    hands: list[list[HandLandmark]] = Field(
        min_length=1,
        max_length=MAX_HANDS,
        description=(
            f"1 a {MAX_HANDS} manos; cada mano debe traer exactamente "
            f"{HAND_POINTS_COUNT} puntos (x, y, z)."
        ),
    )

    @model_validator(mode="after")
    def check_points_per_hand(self) -> Self:
        """Exige 21 puntos en cada mano (los errores llegan como 422 con la ruta exacta)."""
        for index, hand in enumerate(self.hands):
            if len(hand) != HAND_POINTS_COUNT:
                raise ValueError(
                    f"hands[{index}] debe tener exactamente {HAND_POINTS_COUNT} puntos, "
                    f"tiene {len(hand)}."
                )
        return self


class RecognizeResponse(BaseModel):
    """Salida del reconocimiento: predicción, confianza, acierto, feedback y latencia."""

    predicted_slug: str = Field(description='Slug de la seña predicha (p. ej. "gracias").')
    confidence: float = Field(
        ge=0.0,
        le=1.0,
        description="Nivel de confianza de la predicción, entre 0 y 1.",
    )
    is_match: bool = Field(description="True si la seña predicha coincide con la objetivo.")
    feedback_code: FeedbackCode = Field(
        description=(
            "Retroalimentación para el usuario: ok | low_confidence | unknown_sign | no_match."
        ),
    )
    latency_ms: float = Field(ge=0.0, description="Tiempo de predicción en milisegundos.")
