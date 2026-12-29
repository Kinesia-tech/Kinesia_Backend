# Etapas de construcción

Construye en este orden. Cada etapa es una rama y un PR. Las reglas están en `INSTRUCTIONS.md` (se cita como **I§número**) y las tablas en `docs/DATA_MODEL.md`.

| Etapa | Tema | Historias | Sprint de referencia | Modelo sugerido |
|---|---|---|---|---|
| 0 | Base del proyecto | HU-02 | 1 | Sonnet |
| 1 | Base de datos de identidad | HU-01, HU-17 | 1 | Sonnet |
| 2 | Autenticación y sesión | HU-02, HU-25 | 1 | Opus |
| 3 | Perfil, archivos y cuentas | HU-07, HU-17, HU-26 | 2 | Sonnet |
| 4 | Colegios y membresías | HU-07 | 2 | Opus |
| 5 | Clases y solicitudes | HU-07, HU-27 | 2 | Opus |
| 6 | Contenido y videos | HU-09, HU-29 | 2 | Sonnet |
| 7 | Juegos, puntaje y desbloqueo | HU-13, HU-19, HU-30 | 3 | Opus |
| 8 | Tareas de clase | HU-28 | 3 | Opus |
| 9 | Reportes de progreso | HU-20 | 4 | Sonnet |
| 10 | Reconocimiento por cámara | HU-13, HU-17 | 3 | Sonnet |
| 11 | Endurecimiento, auditoría e integración | HU-31, HU-32 | 4 | Opus |
| 12 | Publicación | HU-23 | 4 | Opus |

### Estado de las etapas

Estados: pendiente, en curso, en revisión, fusionada. Cada etapa actualiza su fila al empezar y al abrir el PR; la etapa siguiente marca la anterior como fusionada. La fecha es la del último cambio de estado, en hora de Colombia.

| Etapa | Estado | PR | Fecha |
|---|---|---|---|
| 0 | Fusionada | #2 | 2026-12-23 |
| 1 | Fusionada | #3 | 2026-12-23 |
| 2 | Fusionada | #4 | 2026-12-23 |
| 3 | Fusionada | #5 | 2026-12-23 |
| 4 | En revisión | #7 | 2026-12-29 |
| 5 | En revisión | #8 | 2026-12-29 |
| 6 | En revisión | #9 | 2026-12-29 |
| 7 a 12 | Pendiente | – | – |

Los sprints son una referencia para Jira: lo que manda es completar cada etapa con calidad.

**Al cerrar cada etapa** se cumple la definición de terminado y se entrega el reporte (I§14). Las listas "Pruebas clave" son el mínimo, no el total.

---

## Etapa 0. Base del proyecto

Rama: `feature/stage-00-api-foundation`

**Tareas**
1. Crear el proyecto NestJS ESM en `api/`, con `strict`, linter y Vitest.
2. Validar variables de entorno al arrancar. Crear `.env.example`.
3. Configurar prefijo, `ValidationPipe`, `helmet`, CORS, límite de intentos, Swagger y `GET /api/v1/health`.
4. Crear el filtro global de errores con el formato de I§5, y la paginación común.
5. Crear `docker-compose.yml` con PostgreSQL 16 y `data-source` con los comandos `migration:generate`, `migration:run` y `migration:revert`.
6. Crear `.github/workflows/api-ci.yml`: lint, tipos, pruebas con PostgreSQL y build. Se activa en todo PR y push que toque `api/**`.
7. Copiar los documentos a `api/` y crear `api/CLAUDE.md`, que remita a `INSTRUCTIONS.md`, `STAGES.md` y `docs/DECISIONS.md`.
8. Configurar la verificación de fronteras entre capas.

**Pruebas clave:** el servidor no arranca si falta una variable; un campo desconocido da 400 con el formato correcto; un servicio inyectado funciona en Vitest; `health` comprueba la base.

---

## Etapa 1. Base de datos de identidad

Rama: `feature/stage-01-identity-schema`

**Tareas**
1. Migración con `users`, `refresh_tokens`, `password_tokens`, `legal_documents`, `legal_consents` y `audit_logs`.
2. Entidades, mappers y repositorios.
3. Generador de códigos `KIN-`, `INS-` y `CLS-`.
4. Seeds `admin` y `legal`, este último a partir de `docs/LEGAL_DRAFT.md`.
5. Servicio de auditoría reutilizable.

**Pruebas clave:** correo repetido con distinta mayúscula se rechaza; el seed corre dos veces sin duplicar; 1.000 códigos sin caracteres ambiguos; la migración se revierte limpia.

---

## Etapa 2. Autenticación y sesión

Rama: `feature/stage-02-auth`

**Tareas** (I§6)
1. Registro de estudiantes con fecha de nacimiento, términos y declaración de representante legal.
2. Login, refresh rotativo con detección de reutilización, logout y logout de todas las sesiones.
3. Guards de autenticación, estado de cuenta y `platform_role`.
4. Puerto `EmailSender` con los adaptadores `console`, `smtp` y `resend`.
5. Recuperación de contraseña y activación de cuenta por enlace.
6. `GET /auth/me` y consulta pública de documentos legales.

**Pruebas clave:** menor sin declaración da 400; cumple 18 justo hoy; reutilizar un refresh revoca la familia; dos pestañas a la vez no cierran la sesión; suspendido con token vigente da 403; recuperar con un correo inexistente responde igual; un enlace usado o vencido falla; cambiar la contraseña cierra las sesiones.

---

## Etapa 3. Perfil, archivos y cuentas

Rama: `feature/stage-03-profiles-and-accounts`

**Tareas**
1. Puerto de almacenamiento y adaptador de Backblaze (I§9).
2. Editar nombre, apellido, teléfono y foto. Cambiar contraseña.
3. Eliminar la cuenta propia (I§6).
4. Consultar, dar y revocar consentimientos.
5. Administrador: listar, filtrar, suspender, banear, reactivar y eliminar cuentas.

**Pruebas clave:** `key` de otra persona se rechaza; archivo de tipo o tamaño incorrecto se rechaza y se borra; el último administrador no puede eliminarse; un administrador no puede banearse; un baneo corta el acceso de inmediato.

---

## Etapa 4. Colegios y membresías

Rama: `feature/stage-04-institutions`

> **Cumplido el 2026-12-29** (PEN-13): `storage:cors` y `storage:check` terminaron bien en el bucket real.
>
> **ANTES DE EMPEZAR LA ETAPA 4:** pedir al encargado que confirme que creó el bucket privado, la llave limitada a ese bucket y completó `STORAGE_*` en `api/.env`. No escribir código de la etapa 4 hasta ejecutar, con su permiso, los scripts de CORS y de comprobación del bucket, y verificar que subir, leer y borrar funciona de verdad. Si algo falla, se corrige en la rama de la etapa 3 y luego se crea la rama de la etapa 4.
>
> Los scripts son `npm run storage:cors` y `npm run storage:check`. El de CORS necesita además una llave temporal para todos los buckets (DEC-57, PEN-13).

**Tareas** (I§7, I§8)
1. Migración de `institutions` e `institution_memberships`.
2. Administrador: crear colegio con su cuenta y `activationUrl`, listar, editar, suspender, reactivar, eliminar y regenerar el enlace mientras no se haya activado.
3. Guard de membresía por colegio y rol. Suspensión del colegio.
4. Nombrar y retirar profesores por código `KIN-`.
5. Colegio: ver su información, cambiar su logo y listar sus miembros.
6. Completar lo que la etapa 3 dejó pendiente porque no había membresías: `memberships` en `Me`, el filtro `role` de `GET /admin/users` por rol de colegio, terminar las membresías al eliminar una cuenta y rechazar con `409` que se elimine el último administrador de un colegio (I§6).

Si el correo del colegio ya tiene cuenta, se le agrega la membresía y no se crea otra persona ni un enlace.

**Restricciones e índices** (DEC-60)
- `contact_email` en minúsculas; `ended_at >= joined_at`; índice `(user_id, status)`.
- `updated_at` en las membresías; CHECK que hace coincidir `status` y `ended_at`.
- Único `(id, institution_id)` en las membresías, para las llaves compuestas de la etapa 5 (DEC-61).

**Pruebas clave:** persona con roles distintos en dos colegios; suspender el colegio A no afecta el B ni el espacio personal; el colegio A no ve al B; nombrar profesor a un estudiante activo da 409.

---

## Etapa 5. Clases y solicitudes

Rama: `feature/stage-05-classrooms`

**Tareas** (I§8)
1. Migración de `classrooms`, `classroom_teachers`, `classroom_enrollments` y `classroom_requests`.
2. Crear, editar y archivar clases.
3. Asignar y retirar profesores de una clase.
4. Solicitar ingreso y salida; cancelar, aprobar y rechazar.
5. Retirar estudiantes. Terminar la membresía al salir de la última clase.
6. Al retirar a un profesor del colegio, quitarlo de sus clases.
7. Completar los efectos de eliminar una cuenta: membresías, clases y solicitudes.

**Restricciones e índices** (DEC-60)
- **Llaves foráneas compuestas (DEC-61):** `classrooms` lleva un único `(id, institution_id)`. `classroom_teachers` y `classroom_enrollments` llevan `institution_id`, con llaves `(classroom_id, institution_id)` hacia `classrooms` y `(membership_id, institution_id)` hacia `institution_memberships`. Así la base impide unir una clase de un colegio con una membresía de otro. Requiere prueba propia.
- Únicos parciales de profesor activo y de solicitud pendiente; `ended_at >= enrolled_at`; índices por `membership_id` y `classroom_requests (classroom_id, status)`.
- Además: índices en `classrooms.institution_id` y `classroom_requests.user_id`; CHECK que hace coincidir `status` y `ended_at` en las inscripciones; CHECK: una solicitud pendiente no tiene `resolved_at`, y una resuelta sí.

**Pruebas clave:** aprobar dos veces a la vez crea una sola inscripción; un profesor no aprueba en clases ajenas; un profesor no puede cambiar profesores; salir de una de dos clases conserva la membresía; volver a una clase reactiva la misma inscripción; código de clase archivada o de colegio suspendido se rechaza.

---

## Etapa 6. Contenido y videos

Rama: `feature/stage-06-content`

**Tareas** (I§9)
1. Migración de `levels`, `categories`, `contents` y `content_components`. Seed `catalog`.
2. Administrador: categorías, contenidos, componentes de frases, carga de videos, publicar y archivar.
3. Generación y validación de slugs.
4. Lectura para usuarios: niveles con totales, categorías y diccionario con filtros y búsqueda.
5. Marcar un contenido como practicado (`last_practiced_at`), con la tabla `user_content_progress`.
6. Script que revisa que cada video publicado existe en el bucket.

**Restricciones e índices** (DEC-60)
- Formato de slug en categorías y contenidos; `position > 0`; `unlock_threshold` de 0 a 100; video obligatorio al publicar; una frase no se contiene a sí misma; aciertos entre 0 y el total de intentos.
- Índices `categories (level_id, position)`, `contents (category_id, status)`, `content_components (component_id)` y `user_content_progress (content_id)`.

**Pruebas clave:** solo el administrador escribe; `N` y `Ñ` tienen slugs distintos; un borrador no aparece; publicar sin video da 409; una frase con componentes sin publicar no se publica; los totales cambian al publicar.

---

## Etapa 7. Juegos, puntaje y desbloqueo

Rama: `feature/stage-07-games`

**Tareas** (I§10, I§11)
1. Migración de `game_rounds`, `round_questions` y `user_level_unlocks`.
2. Dominio puro de puntuación, dominio de señas y desbloqueo.
3. Generadores de los 4 juegos y disponibilidad por nivel.
4. Crear ronda, responder, segunda oportunidad y cierre en una transacción.
5. Progreso personal por nivel e historial de rondas completadas.
6. Completar `GET /levels` con `unlocked` y `games`, que la etapa 6 dejó fuera a propósito (DEC-80).

**Restricciones e índices** (DEC-60)
- Puntajes de 0 a 100; `expires_at > started_at`; `completed_at >= started_at`; `failed_matches`, `elapsed_ms` y `position` no negativos; único `(round_id, position)`.
- Índices `game_rounds (user_id, status, completed_at)` y `round_questions (content_id)`.
- Además: CHECK: una ronda completada tiene puntaje y fecha, y una en curso no.

**Pruebas clave:** los ejemplos de I§10 dan 91 y 69; la respuesta correcta nunca aparece en la creación ni tras un primer fallo; responder dos veces a la vez cuenta una sola; una ronda ajena da 404; una ronda vencida no cuenta; un nivel bloqueado da 403; dominar justo el 80 % desbloquea; agregar señas no vuelve a bloquear; Ñ y N se distinguen en Deletreo.

---

## Etapa 8. Tareas de clase

Rama: `feature/stage-08-assignments`

**Tareas** (I§11)
1. Migración de `assignments`, `assignment_results` y `enrollment_content_progress`. Agregar el contexto de tarea a `game_rounds`.
2. Crear, editar, ordenar y archivar tareas.
3. Jugar rondas dentro de una tarea y actualizar ambos progresos.
4. Calcular puntaje, estado y desbloqueo de la siguiente.
5. Vista del estudiante y resultados para profesor y colegio.

**Restricciones e índices** (DEC-60)
- `assignment_id` y `enrollment_id` de una ronda: ambos con valor o ambos nulos; posición única entre tareas activas; `min_score` y `score` de 0 a 100; aciertos entre 0 y el total de intentos.
- Índices `assignments (level_id)`, `assignment_results (enrollment_id)`, `game_rounds (assignment_id, enrollment_id)` y `enrollment_content_progress (content_id)`.
- Además: CHECK: `required_games` no puede estar vacío.

**Pruebas clave:** clase nueva empieza en cero aunque el progreso personal esté avanzado; una ronda personal no cambia el de clase; un juego sin jugar vale 0; bajar el mínimo aprueba a quien ya lo alcanzaba; entrega tardía queda marcada; estudiante retirado no puede jugar la tarea; nivel bloqueado en lo personal se puede jugar por tarea.

---

## Etapa 9. Reportes de progreso

Rama: `feature/stage-09-reports`

**Tareas**
1. Resumen de clase: estudiantes activos en 7 días, señas dominadas, tareas aprobadas y pendientes por revisar.
2. Lista de estudiantes con filtros, y detalle por estudiante: por nivel, por juego y categorías con menos aciertos.
3. Resumen del colegio y resumen global del administrador.

**Restricciones e índices** (DEC-60)
- No crea tablas. Si un reporte resulta lento, el índice va en una migración nueva.

**Pruebas clave:** clase vacía devuelve ceros, no errores; un profesor no ve otra clase ni la práctica personal; los promedios coinciden con un cálculo manual; sin consultas repetidas por cada estudiante.

---

## Etapa 10. Reconocimiento por cámara

Rama: `feature/stage-10-recognition`

**Tareas** (I§12, `docs/RECOGNITION_CONTRACT.md`)
1. Migración de `recognition_attempts`.
2. Puerto `RecognitionGateway` con los modos `mock`, `http-stub` y `http`.
3. Guard de consentimiento, validación de frames y comprobaciones previas.
4. Endpoints `evaluate` y `status`.
5. Prueba de contrato contra el servicio Python real en local, sin modificarlo.

**Restricciones e índices** (DEC-60)
- `confidence` de 0 a 1; `latency_ms` no negativo; índice `(user_id, created_at)`.
- Además: `is_simulated` sin valor por defecto, para que el código siempre lo indique.

**Pruebas clave:** sin consentimiento da 403; revocarlo bloquea de inmediato; Python apagado o lento da 503 en unos 3 segundos; una seña con movimiento responde `DYNAMIC_NOT_SUPPORTED`; las coordenadas no aparecen en logs ni en la base; un intento no cambia el progreso.

---

## Etapa 11. Endurecimiento, auditoría e integración

Rama: `feature/stage-11-hardening`

**Tareas**
1. Comprobar que todas las acciones de I§13 quedan en auditoría. Consulta para administrador y colegio.
2. Matriz de permisos automatizada: cada endpoint con cada rol, y aislamiento entre dos colegios.
3. Revisar consultas lentas, índices, dependencias vulnerables y logs.
4. Seed `demo`.
5. Comparar `docs/FRONTEND_INTEGRATION.md` con el OpenAPI generado y corregir diferencias. Guardar `docs/openapi.json`.
6. Prueba e2e del recorrido completo: colegio → profesor → clase → solicitud → tarea → ronda → reporte.
7. Escribir `api/README.md`.

---

## Etapa 12. Publicación

Rama: `feature/stage-12-deployment`

**Antes de empezar, pregunta al encargado por PEN-01, PEN-02, PEN-04 y PEN-10.**

**PEN-09 bloquea la publicación:** mientras los textos legales tengan espacios entre corchetes, en producción no hay documento vigente y el registro no funciona (DEC-45).

**Tareas** (I§16)
1. Preparar `deploy-manifest.json`, el script de empaquetado y la configuración de Amplify para un proyecto en la subcarpeta `api/`. Consulta la documentación vigente de AWS.
2. Ejecutar el paquete localmente, fuera del repositorio, y comprobar su tamaño.
3. Neon: base, conexión directa para migraciones y *pooled* para la aplicación. Ejecutar migraciones y seeds.
4. Backblaze: bucket privado, llave limitada a ese bucket y CORS. **Repetir `npm run storage:cors` cuando exista la dirección pública del frontend:** hoy el bucket solo acepta `http://localhost:5173`. El script reemplaza las reglas con las direcciones de `CORS_ORIGINS`, así que deben estar todas, y necesita otra llave temporal (DEC-57). Después, `npm run storage:check`.
5. Render: variables de Python con su clave interna. Requiere coordinar con Héctor.
6. Amplify: variables, publicación y regla `/api/<*>` en el frontend. Configurar `trust proxy` con el número exacto de saltos o las direcciones del proxy, **nunca `true`**, porque permitiría falsificar la IP con `X-Forwarded-For`. Comprobar que el límite de intentos ve la IP real de cada usuario.
7. Escribir `docs/DEPLOYMENT.md` con pasos, variables y cómo volver atrás.
8. Verificar en producción: registro, sesión en Chrome y Safari, recuperación, carga y lectura de video, una ronda, y `recognition/status`.
9. PR final de `develop` a `main`.

Si la cuenta de AWS no existe todavía, completa 1, 2 y 7 y deja el resto como pendiente explícito.
