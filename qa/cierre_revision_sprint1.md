# Cierre de Revisión QA — Sprint 1 (Kinesia)

**Fecha:** 2026-12-29  
**Rol:** QA / Testing  
**Alcance revisado:** `Kinesia_Backend` (FastAPI + NestJS `api/`), `Kinesia_Frontend` y Modelo de Datos (24 tablas).  
**Veredicto general:** **APROBADO CON OBSERVACIONES** *(1 bloqueo externo en contenido LSC + 3 hallazgos de severidad Alta en FastAPI + E2E con PostgreSQL pendiente de levantar Docker)*.

---

## 1. Estado de las 5 tareas de QA del Sprint 1

| # | Tarea | Estado | Entregable / Observación |
| :---: | :--- | :---: | :--- |
| 1 | Tabla de pruebas de permisos para los 4 roles | ✅ Completada | `qa/matriz_pruebas_permisos_4_roles.md` (36 casos + 13 negativos alineados a las 24 tablas). |
| 2 | Colección de pruebas API (Postman / Thunder Client) para Login y Registro | ✅ Completada | `qa/Kinesia_Sprint1_QA.postman_collection.json` (4 carpetas, 25 requests con assertions automáticas). |
| 3 | Probar `POST /v1/recognize` (FastAPI) con datos buenos y malos | ✅ Completada | 89 tests unitarios en verde + 30 pruebas QA ejecutadas; **7 defectos detectados**. |
| 4 | Revisar ortografía y orden de ~100 palabras en `curriculum_lsc.json` | ⛔ Bloqueada | El archivo `curriculum_lsc.json` no existe en ningún repositorio ni rama (`PEN-07`). Se auditó lo existente (27 letras con `Ñ` + 5 saludos en frontend, sin faltas de ortografía). |
| 5 | Cerrar revisión de Sprint 1 reportando errores encontrados | ✅ Completada | Este documento (`qa/cierre_revision_sprint1.md`). |

---

## 2. Resultados reales de pruebas ejecutadas

| Componente | Comando / Prueba | Resultado | Detalle |
| :--- | :--- | :---: | :--- |
| **FastAPI (`Kinesia_Backend`)** | `ruff check .` y `ruff format --check .` | ✅ PASS | 0 errores de lint, 32 archivos formateados. |
| **FastAPI (`Kinesia_Backend`)** | `pytest --cov=app --cov-report=term-missing` | ✅ PASS | **89/89 pruebas en verde**, 99 % cobertura *(1 warning de deprecación `httpx` en `TestClient`)*. |
| **FastAPI `/v1/recognize`** | Batería QA (30 casos buenos, malos y borde) | ⚠️ Con hallazgos | Casos básicos `200`/`401`/`422` OK; 7 defectos en casos borde y seguridad. |
| **NestJS (`Kinesia_Backend/api`)** | `prettier`, `eslint`, `tsc --noEmit` | ✅ PASS | 0 errores; fronteras Clean Architecture validadas. |
| **NestJS (`Kinesia_Backend/api`)** | `npm test` (Vitest unitarias y arquitectura) | ✅ PASS | **223/223 pruebas en verde** (28 archivos). |
| **NestJS (`Kinesia_Backend/api`)** | `npm run test:e2e` (integración PostgreSQL 16) | ⏸️ Pendiente | No ejecutado porque Docker Desktop estaba cerrado en la máquina de pruebas. |
| **Base de Datos (PDF 24 tablas)** | Revisión de migraciones SQL | ✅ Coincide | 6 tablas de identidad en `develop` + 18 tablas en `origin/feat/full-db-schema` = **24 tablas exactas**. |
| **Frontend (`Kinesia_Frontend`)** | Revisión de código y ramas | ⚠️ En transición | La SPA completa está en `feat/frontend-spa-layered-architecture` (PR hacia `develop`); aún usa mocks en `localStorage`. |

---

## 3. Reporte de errores y hallazgos encontrados

### Bloqueante

| ID | Área / Responsable | Descripción | Evidencia | Acción sugerida |
| :--- | :--- | :--- | :--- | :--- |
| **BUG-01** | Contenido LSC *(Yualinis)* | **`curriculum_lsc.json` no existe** en ningún repositorio ni rama, bloqueando la revisión de las ~100 palabras. | Búsqueda en `Kinesia_Backend` y `Kinesia_Frontend` + `api/docs/DECISIONS.md` (`PEN-07`). | Entregar y subir `curriculum_lsc.json` para auditoría de ortografía, slugs y orden LSC. |

---

### Severidad Alta

| ID | Área / Responsable | Descripción | Evidencia | Acción sugerida |
| :--- | :--- | :--- | :--- | :--- |
| **BUG-02** | FastAPI Seguridad *(Héctor)* | **Clave de desarrollo permitida en producción:** `APP_ENV=production` arranca sin error usando `dev-internal-key-change-me`. | `app/core/config.py` (línea 9); verificado instanciando `Settings(app_env="production")`. | Validar en `Settings` y abortar el arranque si `is_production` usa la clave por defecto. |
| **BUG-03** | FastAPI Dominio LSC *(Héctor)* | **Colisión `Ñ` con `N` y catálogo desalineado:** `to_slug("seña")` devuelve `"sena"` y `to_slug("niño")` devuelve `"nino"`. Además `SIGN_CATALOG` solo tiene 8 palabras y **ninguna letra del abecedario**. | `app/ml/predictor.py` (líneas 25–51) vs estándar de NestJS (`letra-enie`, `ñ → ni`). | Preservar distinción `Ñ`/`N` antes de `NFKD` y alinear slugs con el catálogo de NestJS. |
| **BUG-04** | FastAPI Docs / Seguridad *(Héctor)* | **Exposición de secreto en documentación/CORS:** `documentacion.txt` y `CORS_ORIGINS=http://localhost:5173` sugieren que el frontend llame a FastAPI con `X-Internal-API-Key`, rompiendo `DEC-34`. | `README.md` (línea 50), `api/docs/RECOGNITION_CONTRACT.md` (§5 #8–#9). | Restringir llamadas exclusivamente a NestJS → FastAPI y corregir la documentación. |

---

### Severidad Media

| ID | Área / Responsable | Descripción | Evidencia | Acción sugerida |
| :--- | :--- | :--- | :--- | :--- |
| **BUG-05** | FastAPI Validación *(Héctor)* | **Acepta `NaN`, `Infinity` y `-Infinity` en coordenadas `(x, y, z)`** devolviendo `200 OK` en lugar de `422`. | `app/schemas/recognize.py` (`HandLandmark`); verificado enviando JSON crudo con `NaN`/`Infinity`. | Agregar `Field(allow_inf_nan=False)` en `x`, `y`, `z`. |
| **BUG-06** | FastAPI Validación *(Héctor)* | **`target_sign` con solo espacios (`"   "`) devuelve `200 OK`** produciendo slug vacío `""`. | `app/schemas/recognize.py` (líneas 38–42). | Hacer `.strip()` y rechazar con `422` si el slug resultante queda vacío. |
| **BUG-07** | FastAPI Contrato *(Héctor)* | **`input_type: "sequence"` se acepta pero se ignora** por completo; no recibe múltiples frames ni cambia el procesamiento. | `app/api/v1/recognize.py` (el campo `payload.input_type` no se lee). | Soportar `frames` (propuesta v2) o rechazar `"sequence"` explícitamente mientras no exista. |
| **BUG-08** | NestJS Seguridad *(Andrés)* | **`POST /api/v1/auth/register` no tiene `@Throttle(STRICT_RATE_LIMIT)`** (solo límite global de 100/min por IP), exponiendo creación masiva de cuentas y carga de CPU en `argon2id`. | `api/src/modules/auth/presentation/auth.controller.ts` (líneas 93–107). | Aplicar `@Throttle` estricto (p. ej. 5–10 req/min por IP) al registro. |
| **BUG-09** | Frontend *(Luis)* | **Desalineación con contrato de NestJS:** la rama SPA todavía usa `localStorage`, rol único y puerto `8000` en vez del contrato de NestJS (`:3000`, JWT en memoria + cookie `httpOnly`, `platformRole` + `memberships`). | `api/docs/FRONTEND_INTEGRATION.md` (§1). | Integrar con la API de NestJS en el siguiente sprint tras fusionar la rama base. |
| **BUG-10** | Legal *(Yaila / Docente)* | **Placeholders sin completar en textos legales (`PEN-09`):** `[fecha]`, `[nombre]`, `[ciudad]`, `[correo]`, `[lista]`, `[plazo]`. En producción bloqueará el registro (`503 TERMS_NOT_AVAILABLE`, `DEC-45`). | `api/docs/LEGAL_DRAFT.md`. | Completar los textos legales antes de desplegar a producción. |

---

### Severidad Baja

| ID | Área / Responsable | Descripción | Evidencia | Acción sugerida |
| :--- | :--- | :--- | :--- | :--- |
| **BUG-11** | FastAPI Validación *(Héctor)* | **Coordenadas booleanas (`true`/`false`) pasan como `1.0`/`0.0`** (`200 OK`) y el error `422` de mano degenerada devuelve `detail` como `string`, mientras Pydantic lo devuelve como `list`. | `app/schemas/recognize.py` y `app/api/v1/recognize.py` (línea 44). | Rechazar booleanos en coordenadas y unificar formato de errores `422`. |
| **BUG-12** | Infra / CI *(Equipo)* | **Workflow `cd.yml` desactualizado:** apunta a AWS App Runner cuando la arquitectura definida usa Render (`DEC-31`, `RECOGNITION_CONTRACT.md` §5 #7). Además existe un warning de `httpx` deprecado en `TestClient`. | `.github/workflows/cd.yml` y salida de `pytest`. | Actualizar despliegue de FastAPI a Render y revisar dependencia `httpx`. |

---

## 4. Acciones recomendadas al iniciar Sprint 2

1. **Destrabar `BUG-01`:** pedir `curriculum_lsc.json` a Yualinis y auditar las ~100 palabras apenas llegue.
2. **Corregir seguridad/validación de FastAPI (`BUG-02` a `BUG-07`)** antes de conectar NestJS en Etapa 10.
3. **Ejecutar pruebas E2E reales de NestJS** (`docker compose up -d` → `npm run test:e2e`) y correr la colección [Kinesia_Sprint1_QA.postman_collection.json](Kinesia_Sprint1_QA.postman_collection.json) contra el servidor en vivo.
4. **Completar el requisito `PEN-13` (Backblaze B2)** antes de arrancar Etapa 4 (Colegios y membresías), donde empezarán las pruebas reales de permisos de los roles **Institución** y **Profesor**.
