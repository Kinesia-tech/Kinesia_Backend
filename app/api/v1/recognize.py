"""Endpoint de reconocimiento de señas a partir de los puntos de la mano."""

import time

from fastapi import APIRouter

from app.core.config import get_settings
from app.core.security import InternalKeyDep
from app.ml.predictor import get_predictor, resolve_feedback_code, to_slug
from app.schemas.recognize import RecognizeRequest, RecognizeResponse

router = APIRouter(tags=["recognize"])


@router.post(
    "/recognize",
    response_model=RecognizeResponse,
    summary="Reconoce una seña a partir de los puntos de la mano",
)
def recognize(payload: RecognizeRequest, _: InternalKeyDep) -> RecognizeResponse:
    """Recibe la seña objetivo, el tipo de entrada y los puntos de las manos.

    - **200**: predicción disponible (slug, confianza 0-1, si acertó, feedback
      y latencia).
    - **401**: falta o es incorrecta la cabecera `X-Internal-API-Key`.
    - **422**: datos incompletos o mal formados (p. ej. una mano con distinto de
      21 puntos, `target_sign` ausente o `input_type` no permitido). El detalle
      indica exactamente qué campo falló.

    No se persiste ningún dato: la petición se procesa en memoria y se descarta.
    """
    predictor = get_predictor(get_settings().predictor)

    start = time.perf_counter()
    predicted_slug, confidence = predictor.predict(payload.hands)
    latency_ms = (time.perf_counter() - start) * 1000

    is_match = predicted_slug == to_slug(payload.target_sign)

    return RecognizeResponse(
        predicted_slug=predicted_slug,
        confidence=confidence,
        is_match=is_match,
        feedback_code=resolve_feedback_code(predicted_slug, is_match, confidence),
        latency_ms=round(latency_ms, 3),
    )
