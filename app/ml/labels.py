"""Catálogo de etiquetas (slugs) del modelo de reconocimiento.

Los slugs siguen la convención del catálogo de NestJS (ver
`api/src/modules/content/domain/slug.ts`):
- Letras: `letra-a` ... `letra-z` y `letra-enie` (Ñ).
- Números: `numero-0` ... `numero-10`.

Este módulo es la fuente de verdad del "nivel básico" (señas fijas) para el
entrenamiento y para la validación del modelo cargado en FastAPI.
"""

from __future__ import annotations

# Letras del abecedario (incluye Ñ). Son señas fijas en el nivel básico.
LETTER_LABELS: tuple[str, ...] = (
    "letra-a",
    "letra-b",
    "letra-c",
    "letra-d",
    "letra-e",
    "letra-f",
    "letra-g",
    "letra-h",
    "letra-i",
    "letra-j",
    "letra-k",
    "letra-l",
    "letra-m",
    "letra-n",
    "letra-enie",
    "letra-o",
    "letra-p",
    "letra-q",
    "letra-r",
    "letra-s",
    "letra-t",
    "letra-u",
    "letra-v",
    "letra-w",
    "letra-x",
    "letra-y",
    "letra-z",
)

# Números del 0 al 10 (señas fijas).
NUMBER_LABELS: tuple[str, ...] = tuple(f"numero-{n}" for n in range(0, 11))

# Nivel básico completo: abecedario + números 0-10.
BASIC_LEVEL_LABELS: tuple[str, ...] = LETTER_LABELS + NUMBER_LABELS


def is_basic_level_label(slug: str) -> bool:
    """Indica si el slug pertenece al catálogo del nivel básico."""
    return slug in BASIC_LEVEL_LABELS
