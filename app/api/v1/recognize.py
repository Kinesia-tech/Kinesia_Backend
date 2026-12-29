"""Endpoint de reconocimiento de señas a partir de los puntos de la mano."""

import time

from fastapi import APIRouter, HTTPException

from app.core.config import get_settings
from app.core.security import InternalKeyDep
from app.ml.normalization import normalize_hands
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

    Los puntos pasan primero por el ajuste de la Scrum 61 (se centran en la
    muñeca y se escalan por el tamaño de la mano) para que el resultado no
    dependa de la posición ni de la distancia de la mano a la cámara.

    - **200**: predicción disponible (slug, confianza 0-1, si acertó, feedback
      y latencia).
    - **401**: falta o es incorrecta la cabecera `X-Internal-API-Key`.
    - **422**: datos incompletos, mal formados o geométricamente inválidos
      (p. ej. una mano con distinto de 21 puntos, `target_sign` ausente,
      `input_type` no permitido o muñeca y nudillo en la misma posición). El
      detalle indica exactamente qué campo o qué problema falló.

    No se persiste ningún dato: la petición se procesa en memoria y se descarta.
    """
    settings = get_settings()
    predictor = get_predictor(settings.predictor, settings.model_path, settings.labels_path)

    try:
        hands = normalize_hands(payload.hands)
    except ValueError as exc:
        # Mano degenerada (tamaño 0): se responde 422 con el motivo, nunca 500.
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    start = time.perf_counter()
    predicted_slug, confidence = predictor.predict(hands)
    latency_ms = (time.perf_counter() - start) * 1000

    is_match = predicted_slug == to_slug(payload.target_sign)

    return RecognizeResponse(
        predicted_slug=predicted_slug,
        confidence=confidence,
        is_match=is_match,
        feedback_code=resolve_feedback_code(predicted_slug, is_match, confidence),
        latency_ms=round(latency_ms, 3),
    )
