"""Endpoint de reconocimiento de señas a partir de los puntos de la mano."""

import time

from fastapi import APIRouter

from app.core.config import get_settings
from app.core.security import InternalKeyDep
from app.ml.predictor import get_predictor, normalize_sign
from app.schemas.recognize import RecognizeRequest, RecognizeResponse

router = APIRouter(tags=["recognize"])


@router.post(
    "/recognize",
    response_model=RecognizeResponse,
    summary="Reconoce una seña a partir de los 21 puntos de la mano",
)
def recognize(payload: RecognizeRequest, _: InternalKeyDep) -> RecognizeResponse:
    """Recibe los puntos de la mano y devuelve la seña predicha.

    - **200**: predicción disponible (seña, confianza 0-1, si acertó y latencia).
    - **401**: falta o es incorrecta la cabecera `X-Internal-Key`.
    - **422**: datos incompletos o mal formados (p. ej. distinto de 21 puntos).

    No se persiste ningún dato: la petición se procesa en memoria y se descarta.
    """
    predictor = get_predictor(get_settings().predictor)

    start = time.perf_counter()
    predicted_sign, confidence = predictor.predict(payload.points)
    elapsed_ms = (time.perf_counter() - start) * 1000

    return RecognizeResponse(
        predicted_sign=predicted_sign,
        confidence=confidence,
        is_match=normalize_sign(predicted_sign) == normalize_sign(payload.expected_sign),
        elapsed_ms=round(elapsed_ms, 3),
    )
