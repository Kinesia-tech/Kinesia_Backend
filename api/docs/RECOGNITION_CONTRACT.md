# Contrato de reconocimiento por cámara

Para **Héctor** (Python), **Andrés** (NestJS) y **Luis** (frontend). Define cómo se conectan sin que ninguno bloquee a los demás.

```text
Navegador ──coordenadas──▶ NestJS ──X-Internal-API-Key──▶ Python (Render)
          ◀──resultado────        ◀──predicción─────────
```

Son **dos servidores separados** que se hablan por HTTP. Python no puede ejecutarse dentro de NestJS, y Amplify solo ejecuta Node.js. Para el frontend existe una sola API: la de NestJS.

---

## 1. Estado actual de Python

Verificado en `Kinesia_Backend`, rama `develop`, commit `0aac8a1`.

| Tema | Estado |
|---|---|
| Endpoint | `POST /v1/recognize`, protegido con `X-Internal-API-Key` |
| Entrada | `target_sign`, `input_type`, `hands` (1 o 2 manos de 21 puntos) |
| Salida | `predicted_slug`, `confidence`, `is_match`, `feedback_code`, `latency_ms` |
| Normalización | Centra en la muñeca y ajusta el tamaño |
| Modelo | **Simulado.** La predicción sale de un hash; no reconoce señas |
| Secuencias | **No funcionan.** `input_type: "sequence"` se acepta, pero nadie lo usa y no hay dónde enviar frames |
| Mano izquierda o derecha | No se distingue |
| Ñ | Queda igual que la N |
| Letras | El catálogo tiene 8 palabras y ninguna letra |

---

## 2. Frontend ↔ NestJS (definitivo)

### `POST /api/v1/recognition/evaluate`

```json
{
  "contentId": "uuid",
  "frames": [
    {
      "hands": [
        { "handedness": "RIGHT", "landmarks": [{ "x": 0.51, "y": 0.72, "z": 0.0 }] }
      ]
    }
  ]
}
```

- `landmarks` lleva exactamente 21 puntos (en el ejemplo se muestra uno).
- Seña `STATIC`: 1 frame. Seña `DYNAMIC`: entre 12 y 40; se recomiendan 24.
- Coordenadas crudas de MediaPipe, redondeadas a 4 decimales. No hay que normalizar.
- `hands` puede ir vacío si no se detectó una mano.
- Límite del cuerpo: 256 KB.

Respuesta `200`:

```json
{
  "isMatch": false,
  "confidence": 0.45,
  "feedbackCode": "NO_MATCH",
  "isSimulated": true
}
```

| `feedbackCode` | Mensaje sugerido | Quién lo decide |
|---|---|---|
| `MATCH` | ¡Muy bien! | Python |
| `NO_MATCH` | Esa es otra seña. Mira el modelo de nuevo | Python |
| `LOW_CONFIDENCE` | Casi. Intenta con más luz | Python |
| `UNKNOWN_SIGN` | Aún no reconocemos esta seña | Python |
| `NO_HAND_DETECTED` | No vemos tu mano | NestJS |
| `HAND_NOT_CENTERED` | Centra la mano en el recuadro | NestJS |
| `DYNAMIC_NOT_SUPPORTED` | La práctica con movimiento llegará pronto | NestJS |

NestJS detecta la mano descentrada si algún punto de `x` o `y` está por debajo de 0,02 o por encima de 0,98.

Errores: `403 CAMERA_CONSENT_REQUIRED`, `409 CAMERA_NOT_SUPPORTED`, `503 RECOGNITION_UNAVAILABLE`.

### `GET /api/v1/recognition/status`

Devuelve `{ "available": true, "isSimulated": true }`.

**El frontend debe llamarlo al abrir la pantalla de cámara.** El plan gratuito de Render apaga el servicio cuando no se usa y la primera petición puede tardar cerca de un minuto. Esta llamada lo despierta. Mientras `available` sea `false`, muestra "Preparando la cámara…" y vuelve a consultar cada 5 segundos.

---

## 3. NestJS ↔ Python hoy (v1)

El adaptador usa el contrato existente, sin pedir cambios:

| NestJS | Python v1 |
|---|---|
| `content.slug` | `target_sign` |
| `frames[0].hands[].landmarks` | `hands` |
| `"photo"` | `input_type` |
| `ok` | `MATCH` |
| `no_match`, `low_confidence`, `unknown_sign` | El mismo código en mayúsculas |

- `isMatch` es verdadero solo si `is_match` es `true` **y** `feedback_code` es `ok`.
- `handedness` se recibe pero no se envía: Python lo rechazaría.
- Una seña `DYNAMIC` no se envía; se responde `DYNAMIC_NOT_SUPPORTED`.
- Un `422` de Python por mano degenerada se convierte en `HAND_NOT_CENTERED`.
- Tiempo máximo: 3 segundos, sin reintento. Si falla: `503`.
- Un `401` de Python (clave interna ausente o incorrecta) se convierte en `503 RECOGNITION_UNAVAILABLE` y se registra como error de configuración, **sin escribir la clave en el log**.

### Modos (`RECOGNITION_MODE`)

| Modo | Llama a Python | `isSimulated` | Uso |
|---|---|---|---|
| `mock` | No | `true` | Desarrollo sin Python |
| `http-stub` | Sí | `true` | Probar la conexión con el modelo simulado |
| `http` | Sí | `false` | Cuando exista el modelo real |

---

## 4. Propuesta v2 para Python

Pendiente de acuerdo con Héctor. No bloquea nada: NestJS funciona con la v1.

```json
{
  "target_slug": "buenos-dias",
  "motion": "DYNAMIC",
  "frames": [
    { "hands": [{ "handedness": "RIGHT", "landmarks": [{ "x": 0.5, "y": 0.7, "z": 0.0 }] }] }
  ]
}
```

Respuesta: la actual más `model_version`, que vale `"stub"` si es simulado. Así NestJS sabría solo si el resultado es real.

---

## 5. Lista para Héctor

| # | Tema | Recomendación | Prioridad |
|---|---|---|---|
| 1 | Varios frames | Adoptar `frames` antes de entrenar señas con movimiento | Alta |
| 2 | Slugs | Usar los del catálogo de NestJS: `letra-a`, `letra-enie`, `numero-5` | Alta |
| 3 | `to_slug` | Dejar de convertir `target_sign`: ya llega como slug | Alta |
| 4 | Clave por defecto | Impedir el arranque en producción con la clave de desarrollo (`app/core/config.py:9`) | Alta |
| 5 | Mano izquierda y derecha | Recibir `handedness` y reflejar la mano izquierda antes de predecir | Media |
| 6 | Confirmar la seña en 2 o 3 lecturas | Recomendado: enviar varios frames en una sola petición y promediar en Python | Media |
| 7 | `cd.yml:81` | El workflow falla por usar `secrets` en un `if`. Además apunta a App Runner y se decidió Render | Media |
| 8 | CORS | Quitar el origen del frontend: solo llama NestJS | Baja |
| 9 | Nota para el frontend | `documentacion.txt:514` pide enviar la clave desde el frontend. **No debe hacerse**: quedaría visible para cualquiera | Alta |

**Datos para entrenar.** Guardar solo coordenadas, y con permiso de quienes participen. Las grabaciones de estudiantes nunca se usan para entrenar: el consentimiento no lo cubre.

---

## 6. Cómo activar el modelo real

1. Python responde con el modelo entrenado y los slugs del catálogo.
2. Se marcan con `supports_camera = true` solo las señas que el modelo reconoce.
3. Se cambia `RECOGNITION_MODE` a `http`.
4. Se prueba con al menos 3 personas y cámaras distintas.

No hay que cambiar código en NestJS ni en el frontend, salvo si se adopta la v2: entonces cambia solo el adaptador de NestJS.
