"""Entrena y exporta el modelo de señas fijas del nivel básico (HU-11).

Entrada: archivos JSONL con muestras de 21 puntos por mano, como los que genera
`scripts/collect_landmarks.py`:

    {"label": "letra-a", "subject": "p1",
     "hands": [[{"x": 0.51, "y": 0.72, "z": -0.01}, ... 21 puntos ...]]}

Salida:
    - `models/sign_model.onnx`: modelo exportado (entrada float32 [N, 126]).
    - `models/labels.json`: lista de slugs en el orden de las clases del modelo.
    - `models/metrics.json`: precisión obtenida y detalle de la evaluación.

Uso:
    python scripts/train_model.py --data data/landmarks.jsonl
    python scripts/train_model.py --data data/train.jsonl --test-data data/test.jsonl
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

import numpy as np
from skl2onnx import convert_sklearn
from skl2onnx.common.data_types import FloatTensorType
from sklearn.metrics import accuracy_score, classification_report
from sklearn.model_selection import GroupShuffleSplit, train_test_split
from sklearn.neural_network import MLPClassifier

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.ml.labels import BASIC_LEVEL_LABELS
from app.ml.normalization import normalize_hand
from app.ml.predictor import FEATURES_PER_HAND, INPUT_FEATURES, hands_to_feature_vector
from app.schemas.recognize import HAND_POINTS_COUNT, HandLandmark

MIN_ACCURACY = 0.85


def load_jsonl(paths: list[Path]) -> list[dict]:
    """Lee y valida las muestras de todos los archivos indicados."""
    records: list[dict] = []
    for path in paths:
        if path.is_dir():
            files = sorted(path.glob("*.jsonl"))
        else:
            files = [path]
        for file in files:
            for line_number, line in enumerate(file.read_text(encoding="utf-8").splitlines(), 1):
                if not line.strip():
                    continue
                record = json.loads(line)
                label = record.get("label")
                if label not in BASIC_LEVEL_LABELS:
                    raise ValueError(
                        f"{file}:{line_number}: etiqueta '{label}' fuera del nivel básico."
                    )
                hands = record.get("hands")
                if not isinstance(hands, list) or not hands:
                    raise ValueError(f"{file}:{line_number}: falta 'hands'.")
                for hand in hands:
                    if len(hand) != HAND_POINTS_COUNT:
                        raise ValueError(
                            f"{file}:{line_number}: cada mano debe tener "
                            f"{HAND_POINTS_COUNT} puntos."
                        )
                records.append(record)
    return records


def to_features(records: list[dict]) -> np.ndarray:
    """Normaliza cada mano igual que FastAPI y construye el vector de 126 floats."""
    rows: list[list[float]] = []
    for record in records:
        normalized = []
        for raw_hand in record["hands"]:
            hand = [HandLandmark(x=p["x"], y=p["y"], z=p["z"]) for p in raw_hand]
            normalized.append(normalize_hand(hand))
        rows.append(hands_to_feature_vector(normalized))
    return np.asarray(rows, dtype=np.float32)


def augment(
    features: np.ndarray, labels: np.ndarray, repeats: int, noise: float, rng: np.random.Generator
) -> tuple[np.ndarray, np.ndarray]:
    """Genera copias ruidosas de las muestras de entrenamiento.

    Se aplica a cada mano por separado para no alterar el vector de relleno de
    la segunda mano cuando solo hay una.
    """
    if repeats <= 0:
        return features, labels
    chunks_x = [features]
    chunks_y = [labels]
    for _ in range(repeats):
        augmented = features.copy()
        for hand_index in range(2):
            start = hand_index * FEATURES_PER_HAND
            end = start + FEATURES_PER_HAND
            hand = augmented[:, start:end]
            # Ruido gaussiano pequeño + escala leve (simula variaciones de captura).
            hand += rng.normal(0.0, noise, size=hand.shape).astype(np.float32)
            hand *= rng.uniform(0.9, 1.1, size=(len(hand), 1)).astype(np.float32)
        chunks_x.append(augmented)
        chunks_y.append(labels)
    return np.concatenate(chunks_x), np.concatenate(chunks_y)


def split_records(
    records: list[dict], test_size: float, seed: int
) -> tuple[list[dict], list[dict]]:
    """Separa train/test, agrupando por participante si hay campo `subject`."""
    subjects = [r.get("subject") for r in records]
    if all(subjects) and len(set(subjects)) > 1:
        splitter = GroupShuffleSplit(n_splits=1, test_size=test_size, random_state=seed)
        train_idx, test_idx = next(splitter.split(records, groups=subjects))
        return [records[i] for i in train_idx], [records[i] for i in test_idx]

    labels = np.array([r["label"] for r in records])
    # Si alguna clase tiene una sola muestra, stratify no es posible.
    _, counts = np.unique(labels, return_counts=True)
    stratify = labels if counts.min() >= 2 else None
    train_idx, test_idx = train_test_split(
        np.arange(len(records)), test_size=test_size, random_state=seed, stratify=stratify
    )
    return [records[i] for i in train_idx], [records[i] for i in test_idx]


def export_onnx(model: MLPClassifier, output: Path) -> list[str]:
    """Exporta el modelo a ONNX y guarda labels.json en el orden exacto de clases.

    El orden de `model.classes_` es el que skl2onnx graba en el grafo ONNX:
    guardar otra lista (p. ej. ordenada alfabéticamente) desalinearía las
    predicciones. Devuelve la lista de etiquetas exportada.
    """
    onnx_model = convert_sklearn(
        model,
        initial_types=[("float_input", FloatTensorType([None, INPUT_FEATURES]))],
        options={"zipmap": False},
    )
    classes = [str(label) for label in model.classes_]
    output.parent.mkdir(parents=True, exist_ok=True)
    output.write_bytes(onnx_model.SerializeToString())
    labels_file = output.with_name("labels.json")
    labels_file.write_text(
        json.dumps(classes, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    return classes


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--data",
        nargs="+",
        required=True,
        type=Path,
        help="JSONL o carpeta de datos de entrenamiento",
    )
    parser.add_argument(
        "--test-data", nargs="*", type=Path, help="JSONL de prueba explícito (opcional)"
    )
    parser.add_argument("--model-out", type=Path, default=Path("models/sign_model.onnx"))
    parser.add_argument("--test-size", type=float, default=0.2)
    parser.add_argument("--seed", type=int, default=42)
    parser.add_argument("--epochs", type=int, default=400, help="Iteraciones máximas del MLP")
    parser.add_argument("--augment", type=int, default=2, help="Copias augmentadas por muestra")
    parser.add_argument("--noise", type=float, default=0.02, help="Desviación del ruido")
    parser.add_argument("--min-accuracy", type=float, default=MIN_ACCURACY)
    args = parser.parse_args()

    records = load_jsonl(args.data)
    if not records:
        raise SystemExit("No se encontraron muestras en los datos indicados.")

    if args.test_data:
        train_records = records
        test_records = load_jsonl(args.test_data)
    else:
        train_records, test_records = split_records(records, args.test_size, args.seed)

    if not train_records or not test_records:
        raise SystemExit("La división train/test dejó algún conjunto vacío.")

    x_train = to_features(train_records)
    y_train = np.array([r["label"] for r in train_records])
    x_test = to_features(test_records)
    y_test = np.array([r["label"] for r in test_records])

    rng = np.random.default_rng(args.seed)
    x_train_aug, y_train_aug = augment(x_train, y_train, args.augment, args.noise, rng)

    model = MLPClassifier(
        hidden_layer_sizes=(128, 64),
        activation="relu",
        alpha=1e-4,
        max_iter=args.epochs,
        early_stopping=True,
        validation_fraction=0.15,
        n_iter_no_change=20,
        random_state=args.seed,
    )
    model.fit(x_train_aug, y_train_aug)

    predictions = model.predict(x_test)
    accuracy = float(accuracy_score(y_test, predictions))
    report = classification_report(y_test, predictions, output_dict=True, zero_division=0)

    classes = export_onnx(model, args.model_out)
    metrics = {
        "accuracy": accuracy,
        "min_accuracy": args.min_accuracy,
        "train_samples": len(train_records),
        "test_samples": len(test_records),
        "classes": classes,
        "classification_report": report,
    }
    metrics_file = args.model_out.with_name("metrics.json")
    metrics_file.write_text(
        json.dumps(metrics, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )

    print(
        f"Precisión en prueba: {accuracy:.2%} ({len(test_records)} muestras, {len(classes)} clases)"
    )
    print(f"Modelo exportado: {args.model_out}")
    print(f"Etiquetas: {args.model_out.with_name('labels.json')}")
    print(f"Métricas: {metrics_file}")
    if accuracy < args.min_accuracy:
        print(
            f"NO CUMPLE el criterio de aceptación (>= {args.min_accuracy:.0%}). "
            "Recolecta más muestras o revisa el dataset.",
            file=sys.stderr,
        )
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
