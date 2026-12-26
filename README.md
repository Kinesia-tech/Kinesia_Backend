# Kinesia Backend

API construida con **FastAPI** y **Python**, configurada con **GitHub Actions (CI/CD)**, **Docker** y despliegue en **AWS (Amazon ECR + AWS App Runner)**.

> **Nota sobre AWS Amplify:** AWS Amplify Hosting despliega aplicaciones frontend/SSR Node.js, por lo que para alojar un backend **FastAPI (Python)** en AWS con la misma simplicidad, el pipeline CD publica el contenedor en **Amazon ECR** y dispara el despliegue en **AWS App Runner**.

## Desarrollo local

```bash
python -m venv .venv
# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
pip install -r requirements-dev.txt
cp .env.example .env   # y editar INTERNAL_API_KEY
uvicorn app.main:app --reload
```

Abre `http://localhost:8000/docs` (Swagger) y prueba `GET /health`, que debe
responder `{"status":"ok"}`.

## Estructura del proyecto

```
app/
├── main.py          # instancia FastAPI, CORS y registro de routers
├── api/v1/          # rutas: health.py (GET /health), recognize.py (POST /v1/recognize)
├── core/            # config.py (Settings desde .env) y security.py (X-Internal-API-Key)
├── ml/              # predictor.py (contrato Predictor + stub + modelo real pendiente)
│                    # y normalization.py (centra en la muñeca y escala los 21 puntos)
└── schemas/         # modelos Pydantic: recognize.py, health.py
tests/               # pytest (rutas, .env, reconocimiento, predictor, normalización)
```

## Rutas

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/` | Mensaje de bienvenida |
| GET | `/health` (y `/v1/health`) | `{"status":"ok"}` — sondeo de vida, sin clave |
| POST | `/v1/recognize` | Reconoce la seña (requiere cabecera `X-Internal-API-Key`) |
| GET | `/docs` | Swagger UI |

## Seguridad (HU-60)

- **Cabecera obligatoria** `X-Internal-API-Key` en `POST /v1/recognize`: la misma
  clave secreta que usa NestJS (`INTERNAL_API_KEY`). Sin ella o con la clave
  incorrecta la API responde **`401 Unauthorized`** (`{"detail":"Clave interna
  inválida o ausente."}`). `GET /health` queda abierto para los sondeos.
- **CORS restringido**:
  - Solo los orígenes de `CORS_ORIGINS` (por defecto `http://localhost:5173`);
    el comodín `*` está prohibido y la configuración falla al arrancar si aparece.
  - Solo métodos `GET` y `POST`.
  - Solo cabeceras `Content-Type` y `X-Internal-API-Key`.
  - Sin credenciales (no se usan cookies).

## Comandos de calidad y pruebas

- `ruff check .` — Linter
- `ruff format --check .` — Verificación de formato
- `pytest --cov=app --cov-report=term-missing` — Tests con cobertura

## API de reconocimiento de señas (HU-04 + HU-59)

`POST /v1/recognize` recibe la **seña objetivo**, el **tipo de entrada** y los
**21 puntos (x, y, z) por mano**; la clave secreta viaja en la cabecera
`X-Internal-API-Key`:

```bash
curl -X POST http://localhost:8000/v1/recognize \
  -H "Content-Type: application/json" \
  -H "X-Internal-API-Key: $INTERNAL_API_KEY" \
  -d '{
        "target_sign": "por-favor",
        "input_type": "photo",
        "hands": [[{"x":0,"y":0,"z":0}, ...21 puntos...]]
      }'
```

| Campo | Tipo | Obligatorio | Descripción |
|---|---|---|---|
| `target_sign` | `string` | ✅ | Seña objetivo (se compara como slug: "Por Favor" == "por-favor") |
| `input_type` | `"photo"` \| `"sequence"` | ❌ (def. `photo`) | Foto fija o secuencia de frames |
| `hands` | `HandLandmark[][]` | ✅ | 1 a 2 manos, cada una con **exactamente 21** puntos `{x,y,z}` |

Respuesta `200 OK`:

```json
{
  "predicted_slug": "agua",
  "confidence": 0.575,
  "is_match": false,
  "feedback_code": "no_match",
  "latency_ms": 0.044
}
```

`feedback_code` ∈ `ok` | `low_confidence` | `unknown_sign` | `no_match`.

**Los puntos se ajustan antes de predecir** (Scrum 61 + 62): se restan a la
muñeca (punto 0) y se dividen por el tamaño de la mano (distancia muñeca →
nudillo del dedo medio, punto 9). Así la predicción no cambia si la mano se
mueve de sitio o se aleja de la cámara, y el frontend puede mandar las
coordenadas crudas de MediaPipe. Una mano degenerada (21 puntos iguales)
responde `422` con el motivo en `detail`.

`401` si falta/es incorrecta la clave y `422` si los datos están incompletos:
el detalle dice **qué campo faltó**, p. ej.
`{"detail":[{"type":"missing","loc":["body","target_sign"],"msg":"Field required"}]}`.
Detalle completo en [`documentacion.txt`](documentacion.txt).

Variables de entorno nuevas: `INTERNAL_API_KEY` (obligatoria en producción) y
`PREDICTOR` (`stub` | `model`).

## CI/CD con GitHub Actions + AWS

- **CI** (`.github/workflows/ci.yml`): se ejecuta en `push` y `pull_request` hacia `main` y `develop` (Ruff lint/format, Pytest y verificación de `docker build`).
- **CD** (`.github/workflows/cd.yml`): se ejecuta en `push` a `main` o manualmente (`workflow_dispatch`). Valida el código, sube la imagen Docker a **Amazon ECR** y actualiza el servicio en **AWS App Runner**.

### Configuración requerida en GitHub (`Settings > Secrets and variables > Actions`)

**Secrets:**
- `AWS_ACCESS_KEY_ID` — Access key de IAM con permisos de ECR y App Runner
- `AWS_SECRET_ACCESS_KEY` — Secret access key de IAM
- `AWS_REGION` — Región de AWS (ej. `us-east-1`)
- `ECR_REPOSITORY` — Nombre del repositorio en Amazon ECR (ej. `kinesia-backend`)
- `APPRUNNER_SERVICE_ARN` — *(Opcional si App Runner tiene auto-deploy por ECR)* ARN del servicio en AWS App Runner

## API principal NestJS y PostgreSQL

Además del servicio FastAPI descrito arriba, `api/` contiene la API principal en NestJS. Ejecuta estos comandos desde una terminal en la raíz del repositorio.

### Preparar y arrancar en local

La API requiere Node.js 22.12.0 o posterior dentro de la línea 22. En Windows, instala nvm-windows una sola vez; luego prepara el entorno así:

```powershell
Set-Location api
nvm install 22.12.0
nvm use 22.12.0
if (-not (Test-Path .env)) { Copy-Item .env.example .env }
npm ci
docker compose up -d
npm run migration:run
npm run seed
npm run start:dev
```

Completa en `api/.env` los valores locales que necesites antes de ejecutar los seeds. Ese archivo es local y no se sube a Git. `npm ci` instala las versiones de `package-lock.json`; no actualiza el lockfile. Docker Compose inicia PostgreSQL 16 en `localhost:5433`.

La API queda en `http://localhost:3000`; salud: `http://localhost:3000/api/v1/health`; Swagger: `http://localhost:3000/api/docs`.

### Comandos principales de `api/`

```powershell
npm run start:dev       # Inicia NestJS en modo desarrollo
npm run build           # Compila la API
npm run typecheck       # Comprueba los tipos TypeScript
npm run lint            # Ejecuta ESLint
npm test                # Ejecuta pruebas unitarias y de arquitectura
npm run test:e2e        # Ejecuta pruebas e2e; requiere PostgreSQL
npm run migration:run   # Aplica las migraciones pendientes
npm run migration:revert # Revierte la migración más reciente
npm run seed            # Ejecuta los seeds admin y legal
npm run seed -- legal   # Ejecuta solo el seed legal
npm run seed -- admin   # Ejecuta solo el seed admin
```

Para generar una migración nueva, ejecuta `npm run migration:generate -- NombreEnIngles` desde `api/`. `migration:run` registra cada migración aplicada en `typeorm_migrations` y solo ejecuta las pendientes.

### Archivos privados en Backblaze B2

Configura primero las variables `STORAGE_*` en `api/.env`. Los comandos siguientes revisan la conexión y el CORS del bucket; `storage:cors` también requiere las variables temporales `STORAGE_CORS_*` descritas en `api/INSTRUCTIONS.md`.

```powershell
npm run storage:check
npm run storage:cors
```

Para detener PostgreSQL local sin borrar su volumen de datos, ejecuta `docker compose down` desde `api/`.
