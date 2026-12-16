import secrets
import time
from typing import Annotated

from fastapi import Depends, FastAPI, Header, HTTPException, status
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.predictor import get_predictor, normalize_sign
from app.schemas import RecognizeRequest, RecognizeResponse

settings = get_settings()
app = FastAPI(title=settings.app_name, version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def verify_internal_key(
    x_internal_key: Annotated[str | None, Header(alias="X-Internal-Key")] = None,
) -> None:
    """Guarda de autenticación del servicio interno.

    Compara en tiempo constante (`secrets.compare_digest`) contra la clave configurada
    en `INTERNAL_API_KEY`. Nunca se registra ni se devuelve la clave en los errores.
    """
    expected = get_settings().internal_api_key
    if not x_internal_key or not secrets.compare_digest(x_internal_key, expected):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Clave interna inválida o ausente.",
            headers={"WWW-Authenticate": "ApiKey"},
        )


InternalKeyDep = Annotated[None, Depends(verify_internal_key)]


@app.get("/")
def read_root() -> dict[str, str]:
    return {"message": f"Welcome to {settings.app_name}"}


@app.get("/health")
def health_check() -> dict[str, str]:
    return {"status": "ok"}


@app.post(
    "/v1/recognize",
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
