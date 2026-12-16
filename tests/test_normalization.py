"""Tests de la normalización geométrica de la mano (Scrum 61).

La historia pide verificar que, al mover los mismos puntos a otro lugar de la
pantalla, el resultado normalizado sea idéntico (invariancia por traslación) y
que el mismo vector se obtenga aunque la mano esté más cerca o más lejos
(invariancia por escala).
"""

import math

import pytest

from app.ml.normalization import (
    MIDDLE_FINGER_MCP_INDEX,
    WRIST_INDEX,
    hand_size,
    normalize_hand,
    normalize_hands,
)
from app.schemas.recognize import HAND_POINTS_COUNT, HandLandmark


def _hand(
    offset_x: float = 0.0,
    offset_y: float = 0.0,
    offset_z: float = 0.0,
    scale: float = 1.0,
) -> list[HandLandmark]:
    """Genera una mano de 21 puntos con aspecto de captura de MediaPipe.

    `offset_*` la mueve a otro lugar de la pantalla y `scale` la acerca/aleja
    (ambos se aplican a coordenadas absolutas, como haría la cámara).
    """
    points = []
    for index in range(HAND_POINTS_COUNT):
        x = 0.42 + 0.013 * index + 0.004 * (index % 5)
        y = 0.71 - 0.021 * index + 0.003 * (index % 3)
        z = -0.02 - 0.006 * index
        points.append(
            HandLandmark(
                x=offset_x + scale * x,
                y=offset_y + scale * y,
                z=offset_z + scale * z,
            )
        )
    return points


def _dyadic_hand(offset_x: float = 0.0, offset_y: float = 0.0, offset_z: float = 0.0):
    """Mano con coordenadas binarias exactas (para comparar sin tolerancia)."""
    return [
        HandLandmark(
            x=(0.5 + index / 64) + offset_x,
            y=(0.25 + index / 32) + offset_y,
            z=(0.0625 + index / 128) + offset_z,
        )
        for index in range(HAND_POINTS_COUNT)
    ]


def _flat(points: list[HandLandmark]) -> list[float]:
    """Aplana los puntos a una sola lista de floats (pytest.approx no admite anidados)."""
    return [coordinate for point in points for coordinate in (point.x, point.y, point.z)]


# --------------------------------------------------------------------------- #
# La verificación pedida por la historia: mover los puntos no cambia el resultado
# --------------------------------------------------------------------------- #
def test_normalized_result_is_identical_when_the_hand_moves_on_screen() -> None:
    """Misma mano movida a otro lugar de la pantalla -> mismo vector normalizado."""
    original = _hand()
    moved = _hand(offset_x=0.33, offset_y=-0.27, offset_z=0.05)

    normalized_original = _flat(normalize_hand(original))
    normalized_moved = _flat(normalize_hand(moved))

    # Idéntico salvo el redondeo de coma flotante al restar el nuevo desplazamiento.
    assert normalized_moved == pytest.approx(normalized_original, abs=1e-12)


def test_moving_the_hand_keeps_the_normalized_points_exactly_equal() -> None:
    """Con coordenadas binarias exactas la igualdad es bit a bit (sin tolerancia)."""
    original = _dyadic_hand()
    moved = _dyadic_hand(offset_x=2.0, offset_y=-1.5, offset_z=0.375)

    assert _flat(normalize_hand(moved)) == _flat(normalize_hand(original))


def test_normalization_ignores_how_far_away_the_hand_is() -> None:
    """Mano a la mitad del tamaño (lejos) y al doble (cerca) -> mismo resultado."""
    near = _flat(normalize_hand(_hand(scale=2.0)))
    far = _flat(normalize_hand(_hand(scale=0.5)))

    assert near == pytest.approx(far, abs=1e-12)
    assert near == pytest.approx(_flat(normalize_hand(_hand())), abs=1e-12)


# --------------------------------------------------------------------------- #
# Propiedades de la mano normalizada
# --------------------------------------------------------------------------- #
def test_normalize_places_the_wrist_at_the_origin() -> None:
    wrist = normalize_hand(_hand())[WRIST_INDEX]

    assert (wrist.x, wrist.y, wrist.z) == (0.0, 0.0, 0.0)


def test_normalize_scales_the_hand_to_one_unit_between_wrist_and_middle_mcp() -> None:
    normalized = normalize_hand(_hand())
    wrist = normalized[WRIST_INDEX]
    middle_mcp = normalized[MIDDLE_FINGER_MCP_INDEX]

    distance = math.hypot(middle_mcp.x - wrist.x, middle_mcp.y - wrist.y)
    assert distance == pytest.approx(1.0, abs=1e-12)


def test_hand_size_is_the_distance_from_wrist_to_middle_finger_mcp() -> None:
    hand = _hand()

    expected = math.hypot(
        hand[MIDDLE_FINGER_MCP_INDEX].x - hand[WRIST_INDEX].x,
        hand[MIDDLE_FINGER_MCP_INDEX].y - hand[WRIST_INDEX].y,
    )
    assert hand_size(hand) == pytest.approx(expected)


def test_normalize_keeps_the_21_points_and_does_not_touch_the_input() -> None:
    hand = _hand()
    before = _flat(hand)

    normalized = normalize_hand(hand)

    assert len(normalized) == HAND_POINTS_COUNT
    assert _flat(hand) == before  # la entrada queda intacta
    assert normalized[0] is not hand[0]  # se devuelven puntos nuevos


# --------------------------------------------------------------------------- #
# Casos límite
# --------------------------------------------------------------------------- #
@pytest.mark.parametrize("count", [0, HAND_POINTS_COUNT - 1, HAND_POINTS_COUNT + 1])
def test_normalize_rejects_a_hand_without_21_points(count: int) -> None:
    with pytest.raises(ValueError, match="21 puntos"):
        normalize_hand([HandLandmark(x=0.0, y=0.0, z=0.0)] * count)


def test_normalize_rejects_a_degenerate_hand_with_zero_size() -> None:
    """Sin tamaño no hay escala: la función avisa en vez de dividir por cero."""
    collapsed = [HandLandmark(x=0.3, y=0.4, z=0.1)] * HAND_POINTS_COUNT

    with pytest.raises(ValueError, match="Tamaño de mano nulo"):
        normalize_hand(collapsed)


def test_normalize_hands_applies_to_every_hand() -> None:
    hands = [_hand(), _hand(offset_x=-0.4, offset_y=0.3, scale=0.5)]

    normalized = normalize_hands(hands)

    assert len(normalized) == len(hands)
    for hand in normalized:
        assert len(hand) == HAND_POINTS_COUNT
        assert (hand[WRIST_INDEX].x, hand[WRIST_INDEX].y, hand[WRIST_INDEX].z) == (
            0.0,
            0.0,
            0.0,
        )
