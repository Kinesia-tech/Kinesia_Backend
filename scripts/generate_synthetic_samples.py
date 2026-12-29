"""Genera muestras sintéticas SOLO para probar el pipeline de entrenamiento.

No sustituyen a datos reales de cámara: sirven para verificar que
`train_model.py` + ONNX + FastAPI funcionan de extremo a extremo antes de
recolectar el dataset real con `collect_landmarks.py`.

    python scripts/generate_synthetic_samples.py --out data/smoke
    python scripts/train_model.py --data data/smoke/train.jsonl --test-data data/smoke/test.jsonl
"""

from __future__ import annotations

import argparse
import json
import math
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.ml.labels import BASIC_LEVEL_LABELS

# Esqueleto base de 21 puntos de MediaPipe (mano abierta, normalizada).
# 0: muñeca, 1-4 pulgar, 5-8 índice, 9-12 medio, 13-16 anular, 17-20 meñique.
BASE_HAND = np.array(
    [
        [0.0, 0.0, 0.0],
        [-0.28, -0.15, -0.05],
        [-0.48, -0.36, -0.08],
        [-0.58, -0.62, -0.08],
        [-0.65, -0.84, -0.05],
        [-0.20, -0.68, -0.03],
        [-0.27, -1.03, -0.05],
        [-0.32, -1.30, -0.06],
        [-0.36, -1.50, -0.04],
        [0.0, -1.0, 0.0],
        [0.0, -1.36, -0.02],
        [0.0, -1.62, -0.03],
        [0.0, -1.80, -0.02],
        [0.20, -0.94, 0.02],
        [0.26, -1.28, 0.0],
        [0.29, -1.52, 0.0],
        [0.30, -1.68, 0.01],
        [0.38, -0.82, 0.04],
        [0.48, -1.10, 0.03],
        [0.54, -1.30, 0.03],
        [0.57, -1.44, 0.04],
    ],
    dtype=np.float32,
)

# Cada clase tiene un patrón único de flexión (0=extendido, 1=cerrado) y giro.
FINGER_GROUPS = [
    (1, 4),  # pulgar
    (5, 8),  # índice
    (9, 12),  # medio
    (13, 16),  # anular
    (17, 20),  # meñique
]


def make_pose(label_index: int) -> np.ndarray:
    """Construye una geometría de mano distinguible para una etiqueta."""
    hand = BASE_HAND.copy()
    rng = np.random.default_rng(label_index + 1000)
    # Patrón de flexión por dedo (cada letra/número tiene uno distinto).
    curls = rng.uniform(0.0, 0.9, size=5)
    for finger_index, (start, end) in enumerate(FINGER_GROUPS):
        curl = curls[finger_index]
        mcp = hand[start].copy()
        for point_index in range(start + 1, end + 1):
            # Al cerrar el dedo, los puntos se acercan a la muñeca/palma.
            hand[point_index] = hand[point_index] * (1.0 - 0.55 * curl) + mcp * (0.55 * curl)
    angle = (label_index % 12) * 0.12 - 0.66
    cos_a, sin_a = math.cos(angle), math.sin(angle)
    rotation = np.array([[cos_a, -sin_a], [sin_a, cos_a]], dtype=np.float32)
    hand[:, :2] = hand[:, :2] @ rotation.T
    return hand


def sample_record(label: str, pose: np.ndarray, rng: np.random.Generator, subject: str) -> dict:
    """Aplica transformaciones de cámara (escala, traslación, ruido) a un patrón."""
    scale = rng.uniform(0.12, 0.28)
    offset = np.array([rng.uniform(0.25, 0.75), rng.uniform(0.45, 0.85)], dtype=np.float32)
    hand = pose.copy()
    hand[:, :2] = hand[:, :2] * scale + offset
    hand[:, 2] = hand[:, 2] * scale + rng.normal(0.0, 0.003, size=len(hand))
    hand += rng.normal(0.0, 0.0025, size=hand.shape).astype(np.float32)
    points = [{"x": float(p[0]), "y": float(p[1]), "z": float(p[2])} for p in hand]
    return {"label": label, "subject": subject, "hands": [points]}


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--out", type=Path, default=Path("data/smoke"))
    parser.add_argument("--per-class", type=int, default=20)
    args = parser.parse_args()

    train: list[dict] = []
    test: list[dict] = []
    rng = np.random.default_rng(42)
    for index, label in enumerate(BASIC_LEVEL_LABELS):
        pose = make_pose(index)
        train.extend(
            sample_record(label, pose, rng, f"train-{i % 3}") for i in range(args.per_class)
        )
        test.extend(
            sample_record(label, pose, rng, "test-person")
            for _ in range(max(4, args.per_class // 4))
        )

    args.out.mkdir(parents=True, exist_ok=True)
    for name, rows in (("train.jsonl", train), ("test.jsonl", test)):
        path = args.out / name
        path.write_text(
            "\n".join(json.dumps(r, ensure_ascii=False) for r in rows) + "\n", encoding="utf-8"
        )
        print(f"{path}: {len(rows)} muestras")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
