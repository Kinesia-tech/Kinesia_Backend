"""Normalización geométrica de los puntos de la mano (Scrum 61).

El modelo debe reconocer la misma seña aunque el estudiante esté cerca, lejos o
desplazado a un lado de la cámara. Para lograrlo se centra y se ajusta el
tamaño de la mano:

1. **Centrado**: se resta la posición de la muñeca (punto 0) a los 21 puntos,
   de modo que la muñeca quede siempre en el origen (0, 0, 0).
2. **Escala**: se divide cada coordenada por el tamaño de la mano, es decir la
   distancia muñeca (punto 0) -> nudillo del dedo medio (punto 9), para que la
   mano normalizada mida siempre 1 unidad independientemente de su distancia a
   la cámara.

La distancia de escala se mide en el plano de la imagen (x, y), que es donde
MediaPipe localiza la mano con precisión; la coordenada z (profundidad) también
se centra y se escala con el mismo valor para mantenerla en las mismas unidades
que x e y.
"""

import math
from collections.abc import Sequence

from app.schemas.recognize import HAND_POINTS_COUNT, HandLandmark

# Índices fijos de MediaPipe Hands: 0 = muñeca, 9 = nudillo del dedo medio.
WRIST_INDEX = 0
MIDDLE_FINGER_MCP_INDEX = 9

# Tamaño mínimo aceptable para evitar dividir por cero (mano degenerada).
MIN_HAND_SIZE = 1e-9


def hand_size(hand: Sequence[HandLandmark]) -> float:
    """Distancia (en el plano x, y) entre la muñeca y el nudillo del dedo medio.

    Es la escala de referencia de la mano: con ella el módulo se vuelve
    invariante al tamaño aparente de la mano en el encuadre.
    """
    wrist = hand[WRIST_INDEX]
    middle_mcp = hand[MIDDLE_FINGER_MCP_INDEX]
    return math.hypot(middle_mcp.x - wrist.x, middle_mcp.y - wrist.y)


def normalize_hand(hand: Sequence[HandLandmark]) -> list[HandLandmark]:
    """Centra y escala los 21 puntos de una mano.

    Resta la muñeca (punto 0) a todos los puntos y divide por `hand_size()`
    (distancia muñeca -> nudillo del dedo medio). La mano de entrada no se
    modifica: se devuelven puntos nuevos.

    Raises:
        ValueError: si la mano no tiene exactamente 21 puntos o si su tamaño es
            0 (muñeca y nudillo medio en la misma posición), porque no sería
            posible escalarla.
    """
    if len(hand) != HAND_POINTS_COUNT:
        raise ValueError(
            f"Se esperaban {HAND_POINTS_COUNT} puntos para normalizar la mano, "
            f"se recibieron {len(hand)}."
        )

    size = hand_size(hand)
    if size < MIN_HAND_SIZE:
        raise ValueError(
            "Tamaño de mano nulo: la muñeca y el nudillo del dedo medio están "
            "en la misma posición, no se puede escalar."
        )

    wrist = hand[WRIST_INDEX]
    return [
        HandLandmark(
            x=(point.x - wrist.x) / size,
            y=(point.y - wrist.y) / size,
            z=(point.z - wrist.z) / size,
        )
        for point in hand
    ]


def normalize_hands(hands: Sequence[Sequence[HandLandmark]]) -> list[list[HandLandmark]]:
    """Aplica `normalize_hand` a cada una de las manos recibidas."""
    return [normalize_hand(hand) for hand in hands]
