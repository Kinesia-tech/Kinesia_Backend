"""Autenticación del servicio interno (clave secreta compartida)."""

import secrets
from typing import Annotated

from fastapi import Depends, Header, HTTPException, status

from app.core.config import get_settings


def verify_internal_key(
    x_internal_key: Annotated[str | None, Header(alias="X-Internal-Key")] = None,
) -> None:
    """Guarda de autenticación del servicio interno.

    Compara en tiempo constante (`secrets.compare_digest`) contra la clave configurada
    en `INTERNAL_API_KEY` (entorno o `.env`). Nunca se registra ni se devuelve la
    clave en los mensajes de error.
    """
    expected = get_settings().internal_api_key
    if not x_internal_key or not secrets.compare_digest(x_internal_key, expected):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Clave interna inválida o ausente.",
            headers={"WWW-Authenticate": "ApiKey"},
        )


# Dependencia reutilizable en los endpoints protegidos.
InternalKeyDep = Annotated[None, Depends(verify_internal_key)]
