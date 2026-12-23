"""Re-exporta los modelos de datos principales para comodidad de los consumidores.

Ej.: `from app.schemas import RecognizeRequest`
"""

from app.schemas.health import HealthResponse
from app.schemas.recognize import (
    HAND_POINTS_COUNT,
    MAX_HANDS,
    FeedbackCode,
    HandLandmark,
    InputType,
    RecognizeRequest,
    RecognizeResponse,
)

__all__ = [
    "FeedbackCode",
    "HAND_POINTS_COUNT",
    "HandLandmark",
    "InputType",
    "MAX_HANDS",
    "HealthResponse",
    "RecognizeRequest",
    "RecognizeResponse",
]
