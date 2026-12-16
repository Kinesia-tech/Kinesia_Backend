"""Autenticación del servicio interno (clave secreta compartida con NestJS)."""

import secrets
from typing import Annotated

from fastapi import Depends, Header, HTTPException, status

from app.core.config import get_settings

# Cabecera única aceptada por el servicio (la consume NestJS / el frontend).
INTERNAL_API_KEY_HEADER = "X-Internal-API-Key"


def verify_internal_key(
    x_internal_api_key: Annotated[str | None, Header(alias=INTERNAL_API_KEY_HEADER)] = None,
) -> None:
    """Guarda de autenticación del servicio interno.

    Compara en tiempo constante (`secrets.compare_digest`) contra la clave
    configurada en `INTERNAL_API_KEY` (entorno o `.env`), la misma que usa
    NestJS. Si falta o es incorrecta responde **401 Unauthorized** y nunca
    registra ni devuelve la clave.
    """
    expected = get_settings().internal_api_key
    if not x_internal_api_key or not secrets.compare_digest(x_internal_api_key, expected):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Clave interna inválida o ausente.",
            headers={"WWW-Authenticate": "ApiKey"},
        )


# Dependencia reutilizable en los endpoints protegidos.
InternalKeyDep = Annotated[None, Depends(verify_internal_key)]
