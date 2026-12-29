"""Recolección de puntos de mano (21 landmarks de MediaPipe) para el nivel básico.

Uso (con cámara y `mediapipe` + `opencv-python` instalados):

    python scripts/collect_landmarks.py --label letra-a --samples 60 --subject alumno1

Guarda cada frame en un JSONL (`data/landmarks.jsonl` por defecto):

    {"label": "letra-a", "subject": "alumno1",
     "hands": [[{"x": 0.51, "y": 0.72, "z": -0.01}, ... 21 puntos ...]]}

Solo se guardan coordenadas: ninguna imagen, audio ni dato personal. Pide
consentimiento a quien participa antes de recolectar (ver RECOGNITION_CONTRACT.md).
"""

from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

from app.ml.labels import BASIC_LEVEL_LABELS
from app.schemas.recognize import HAND_POINTS_COUNT

# Requiere `opencv-python` y `mediapipe` (entorno de captura, no el de producción).
try:
    import cv2
    import mediapipe as mp
except ImportError as exc:  # pragma: no cover - depende del entorno de captura
    raise SystemExit("Para recolectar datos instala: pip install opencv-python mediapipe") from exc


def collect(args: argparse.Namespace) -> int:
    label = args.label.strip().lower()
    if label not in BASIC_LEVEL_LABELS:
        raise SystemExit(
            f"Etiqueta '{label}' no válida. Usa una de: {', '.join(BASIC_LEVEL_LABELS)}"
        )

    output = Path(args.out)
    output.parent.mkdir(parents=True, exist_ok=True)

    mp_hands = mp.solutions.hands
    cap = cv2.VideoCapture(args.camera)
    if not cap.isOpened():
        raise SystemExit(f"No se pudo abrir la cámara {args.camera}.")

    saved = 0
    try:
        with mp_hands.Hands(
            static_image_mode=True,
            max_num_hands=1,
            min_detection_confidence=0.6,
        ) as hands:
            print(f"Seña '{label}': presiona ESPACIO para capturar ({args.samples} muestras).")
            print("Presiona ESC para terminar.")
            last_capture = 0.0
            while saved < args.samples:
                ok, frame = cap.read()
                if not ok:
                    break
                display = cv2.flip(frame, 1)
                rgb = cv2.cvtColor(display, cv2.COLOR_BGR2RGB)
                result = hands.process(rgb)

                if result.multi_hand_landmarks:
                    lm = result.multi_hand_landmarks[0]
                    for connection in mp_hands.HAND_CONNECTIONS:
                        cv2.line(
                            display,
                            (
                                int(lm.landmark[connection[0].start].x * display.shape[1]),
                                int(lm.landmark[connection[0].start].y * display.shape[0]),
                            ),
                            (
                                int(lm.landmark[connection[0].end].x * display.shape[1]),
                                int(lm.landmark[connection[0].end].y * display.shape[0]),
                            ),
                            (0, 255, 0),
                            2,
                        )

                cv2.putText(
                    display,
                    f"{label}: {saved}/{args.samples}  [ESPACIO=capturar ESC=salir]",
                    (10, 30),
                    cv2.FONT_HERSHEY_SIMPLEX,
                    0.7,
                    (0, 255, 0),
                    2,
                )
                cv2.imshow("Kinesia - recoleccion", display)

                key = cv2.waitKey(1) & 0xFF
                if key == 27:  # ESC
                    break
                if key == 32 and time.monotonic() - last_capture >= args.delay:  # ESPACIO
                    last_capture = time.monotonic()
                    if not result.multi_hand_landmarks:
                        print("No se detectó mano; vuelve a intentarlo.")
                        continue
                    points = [
                        {"x": p.x, "y": p.y, "z": p.z}
                        for p in result.multi_hand_landmarks[0].landmark
                    ]
                    if len(points) != HAND_POINTS_COUNT:
                        print(
                            f"Se esperaban {HAND_POINTS_COUNT} puntos, se obtuvieron {len(points)}."
                        )
                        continue
                    record = {"label": label, "hands": [points]}
                    if args.subject:
                        record["subject"] = args.subject
                    with output.open("a", encoding="utf-8") as fp:
                        fp.write(json.dumps(record, ensure_ascii=False) + "\n")
                    saved += 1
                    print(f"Guardada muestra {saved}/{args.samples} para '{label}'")
    finally:
        cap.release()
        cv2.destroyAllWindows()

    print(f"Listo: {saved} muestras guardadas en {output}")
    return 0 if saved > 0 else 1


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--label", required=True, help="Slug de la seña (p. ej. letra-a, numero-5)")
    parser.add_argument("--out", default="data/landmarks.jsonl", help="Archivo JSONL de salida")
    parser.add_argument("--samples", type=int, default=60, help="Muestras a capturar")
    parser.add_argument("--camera", type=int, default=0, help="Índice de cámara")
    parser.add_argument("--delay", type=float, default=0.3, help="Segundos mínimos entre capturas")
    parser.add_argument("--subject", default="", help="Identificador anónimo del participante")
    return collect(parser.parse_args())


if __name__ == "__main__":
    sys.exit(main())
