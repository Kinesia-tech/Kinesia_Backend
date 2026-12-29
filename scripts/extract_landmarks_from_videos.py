"""Extrae los 21 puntos de la mano de videos MP4 para entrenar el nivel básico.

Los videos todavía no están cargados: este script deja listo el paso que los
convierte en dataset en cuanto existan. No guarda frames ni imágenes, solo
coordenadas (x, y, z) por mano, igual que `collect_landmarks.py`.

Entrada: un manifest CSV con columnas `slug,archivo` (o `slug,video_key`), por
ejemplo exportado de Postgres `contents` o escrito a mano:

    slug,archivo
    letra-a,letra_a.mp4
    numero-5,numero_5.mp4

Uso con archivos locales:
    python scripts/extract_landmarks_from_videos.py \
      --manifest data/videos.csv --videos-dir data/videos

Uso con Backblaze B2 (S3) usando las mismas variables STORAGE_* de NestJS:
    python scripts/extract_landmarks_from_videos.py --manifest data/videos.csv --from-storage

Salida: `data/landmarks.jsonl`, listo para `scripts/train_model.py`.
"""

from __future__ import annotations

import argparse
import csv
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from app.ml.labels import BASIC_LEVEL_LABELS
from app.ml.normalization import MIN_HAND_SIZE, hand_size
from app.schemas.recognize import HAND_POINTS_COUNT, HandLandmark

# Solo en el entorno de extracción, no en producción.
try:
    import cv2
    import mediapipe as mp
except ImportError as exc:  # pragma: no cover - depende del entorno
    raise SystemExit(
        "Para extraer puntos de videos instala: pip install opencv-python mediapipe"
    ) from exc


def read_manifest(path: Path) -> list[tuple[str, str]]:
    """Lee el CSV `slug,archivo` y valida que cada slug pertenezca al nivel básico."""
    rows: list[tuple[str, str]] = []
    with path.open("r", encoding="utf-8-sig", newline="") as fp:
        reader = csv.DictReader(fp)
        if not reader.fieldnames or "slug" not in reader.fieldnames:
            raise SystemExit("El manifest debe tener la columna 'slug'.")
        source_column = next(
            (name for name in ("archivo", "video_key", "file", "key") if name in reader.fieldnames),
            None,
        )
        if source_column is None:
            raise SystemExit("El manifest debe tener 'archivo' o 'video_key'.")

        for line, row in enumerate(reader, 2):
            slug = (row.get("slug") or "").strip().lower()
            source = (row.get(source_column) or "").strip()
            if slug not in BASIC_LEVEL_LABELS:
                raise SystemExit(
                    f"{path}:{line}: slug '{slug}' no es una seña fija del nivel básico."
                )
            if not source:
                continue
            rows.append((slug, source))
    return rows


def read_from_storage(key: str) -> bytes:
    """Descarga un MP4 de Backblaze B2 usando STORAGE_* (contrato de NestJS)."""
    try:
        import boto3
    except ImportError as exc:  # pragma: no cover
        raise SystemExit("Para leer de Backblaze instala: pip install boto3") from exc

    import os

    required = (
        "STORAGE_ENDPOINT",
        "STORAGE_REGION",
        "STORAGE_BUCKET_NAME",
        "STORAGE_ACCESS_KEY_ID",
        "STORAGE_SECRET_ACCESS_KEY",
    )
    missing = [name for name in required if not os.getenv(name)]
    if missing:
        raise SystemExit(f"Faltan variables de entorno: {', '.join(missing)}")

    client = boto3.client(
        "s3",
        endpoint_url=os.environ["STORAGE_ENDPOINT"],
        region_name=os.environ["STORAGE_REGION"],
        aws_access_key_id=os.environ["STORAGE_ACCESS_KEY_ID"],
        aws_secret_access_key=os.environ["STORAGE_SECRET_ACCESS_KEY"],
    )
    return client.get_object(Bucket=os.environ["STORAGE_BUCKET_NAME"], Key=key)["Body"].read()


def extract_from_video(
    slug: str,
    video_bytes: bytes,
    every_n_frames: int,
    max_frames: int,
    output: Path,
) -> int:
    """Recorre el video con MediaPipe y guarda las muestras válidas en JSONL."""
    # OpenCV necesita una ruta para abrir MP4; se usa un archivo temporal.
    import tempfile

    with tempfile.NamedTemporaryFile(suffix=".mp4", delete=False) as fp:
        fp.write(video_bytes)
        temp_path = Path(fp.name)

    saved = 0
    try:
        cap = cv2.VideoCapture(str(temp_path))
        if not cap.isOpened():
            print(f"AVISO: no se pudo abrir el video de '{slug}'")
            return 0
        mp_hands = mp.solutions.hands
        try:
            with mp_hands.Hands(
                static_image_mode=True,
                max_num_hands=1,
                min_detection_confidence=0.6,
            ) as hands:
                frame_index = 0
                while saved < max_frames:
                    ok, frame = cap.read()
                    if not ok:
                        break
                    if frame_index % every_n_frames != 0:
                        frame_index += 1
                        continue
                    frame_index += 1

                    rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
                    result = hands.process(rgb)
                    if not result.multi_hand_landmarks:
                        continue
                    points = [
                        HandLandmark(x=p.x, y=p.y, z=p.z)
                        for p in result.multi_hand_landmarks[0].landmark
                    ]
                    if len(points) != HAND_POINTS_COUNT or hand_size(points) < MIN_HAND_SIZE:
                        continue

                    record = {
                        "label": slug,
                        "subject": f"video-{slug}",
                        "hands": [[{"x": p.x, "y": p.y, "z": p.z} for p in points]],
                    }
                    with output.open("a", encoding="utf-8") as fp:
                        fp.write(json.dumps(record, ensure_ascii=False) + "\n")
                    saved += 1
        finally:
            cap.release()
    finally:
        temp_path.unlink(missing_ok=True)

    return saved


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--manifest", required=True, type=Path, help="CSV slug,archivo")
    parser.add_argument("--videos-dir", type=Path, help="Carpeta local de MP4")
    parser.add_argument(
        "--from-storage", action="store_true", help="Descargar de Backblaze (STORAGE_*)"
    )
    parser.add_argument("--out", type=Path, default=Path("data/landmarks.jsonl"))
    parser.add_argument(
        "--every-n-frames", type=int, default=5, help="Muestrear 1 de cada N frames"
    )
    parser.add_argument("--max-frames", type=int, default=40, help="Máximo de muestras por video")
    args = parser.parse_args()

    if not args.from_storage and args.videos_dir is None:
        raise SystemExit("Indica --videos-dir o --from-storage.")
    if args.every_n_frames < 1 or args.max_frames < 1:
        raise SystemExit("--every-n-frames y --max-frames deben ser >= 1.")

    rows = read_manifest(args.manifest)
    if not rows:
        raise SystemExit("El manifest no tiene filas con archivo.")

    args.out.parent.mkdir(parents=True, exist_ok=True)
    # Se sobrescribe para no mezclar extracciones antiguas con nuevas.
    args.out.write_text("", encoding="utf-8")

    total = 0
    for slug, source in rows:
        if args.from_storage:
            video_bytes = read_from_storage(source)
        else:
            path = Path(source)
            if not path.is_absolute():
                path = args.videos_dir / path
            if not path.is_file():
                print(f"AVISO: no existe el archivo '{path}' para '{slug}'")
                continue
            video_bytes = path.read_bytes()
        count = extract_from_video(
            slug, video_bytes, args.every_n_frames, args.max_frames, args.out
        )
        total += count
        print(f"{slug}: {count} muestras")

    print(f"Total: {total} muestras en {args.out}")
    return 0 if total > 0 else 1


if __name__ == "__main__":
    sys.exit(main())
