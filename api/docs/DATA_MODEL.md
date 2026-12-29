# Modelo de datos

Reemplaza la propuesta de `kinesia_diagrama.pdf`. El diagrama original tenía 14 tablas; este tiene 24.

**Marcas:** 🆕 nueva · ✏️ modificada · 🔁 reemplaza a otra · ✅ casi igual

---

## 1. Qué cambió y por qué

### Problemas del diagrama original

| # | Problema | Consecuencia | Solución |
|---|---|---|---|
| 1 | `teacher_id` y `student_id` eran únicos en las tablas del colegio | Nadie podía estar en dos colegios | Única la pareja colegio + persona |
| 2 | Un solo rol por usuario (`id_role`) | Un profesor no podía ser también estudiante independiente | El rol vive en la membresía |
| 3 | `courses` mezclaba salón y nivel | No se distinguía una clase de una ruta de contenido | `classrooms` y `levels` separados |
| 4 | Un solo `teacher_id` por curso, obligatorio | No permitía clases con varios profesores o sin profesor | Tabla `classroom_teachers` |
| 5 | Inscripción directa | No había forma de solicitar ni aprobar | Tabla `classroom_requests` |
| 6 | El profesor no podía asignar trabajo | Faltaba una función pedida | `assignments` y `assignment_results` |
| 7 | Un solo progreso por usuario | El de cada clase no podía empezar en cero | Progreso personal y de clase separados |
| 8 | Las frases no guardaban sus señas | No se podía armar una frase ni validar su orden | `content_components` |
| 9 | Sin fecha de nacimiento, teléfono ni foto | No se podía identificar a menores ni editar el perfil | Columnas en `users` |
| 10 | Sin sesiones ni recuperación de contraseña | No se podía cerrar sesión ni recuperar acceso | `refresh_tokens` y `password_tokens` |
| 11 | Colegio con `is_active` | No distinguía suspendido de eliminado | Columna `status` |
| 12 | Sin auditoría | No se sabía quién hizo cada cambio | `audit_logs` |

### De tabla original a tabla nueva

| Original | Nueva | Marca |
|---|---|---|
| `users` | `users` | ✏️ |
| `roles` | Enums `platform_role` y `membership_role`. Son valores fijos que el código conoce; una tabla no aporta | 🔁 |
| `institutions` | `institutions` | ✏️ |
| `institution_teachers`, `institution_students` | `institution_memberships` | 🔁 |
| `courses` | `classrooms`, `classroom_teachers` | 🔁 |
| `course_enrollments` | `classroom_enrollments` | 🔁 |
| `lsc_levels` | `levels` | ✏️ |
| `lsc_categories` | `categories` | ✏️ |
| `lsc_contents` | `contents` | ✏️ |
| `game_sessions` | `game_rounds` | 🔁 |
| `game_attempts` | `round_questions` | 🔁 |
| `user_content_progress` | `user_content_progress` | ✅ |
| `legal_consents` | `legal_consents` | ✏️ |
| – | `legal_documents`, `classroom_requests`, `assignments`, `assignment_results`, `content_components`, `enrollment_content_progress`, `user_level_unlocks`, `recognition_attempts`, `refresh_tokens`, `password_tokens`, `audit_logs` | 🆕 |

---

## 2. Diagrama

```mermaid
erDiagram
    users ||--o{ institution_memberships : has
    institutions ||--o{ institution_memberships : has
    institutions ||--o{ classrooms : owns
    classrooms ||--o{ classroom_teachers : has
    institution_memberships ||--o{ classroom_teachers : teaches
    classrooms ||--o{ classroom_enrollments : has
    institution_memberships ||--o{ classroom_enrollments : enrolls
    classrooms ||--o{ classroom_requests : receives
    users ||--o{ classroom_requests : sends
    classrooms ||--o{ assignments : has
    levels ||--o{ assignments : targets
    assignments ||--o{ assignment_results : produces
    classroom_enrollments ||--o{ assignment_results : earns
    levels ||--o{ categories : groups
    categories ||--o{ contents : contains
    contents ||--o{ content_components : composes
    users ||--o{ game_rounds : plays
    levels ||--o{ game_rounds : scopes
    assignments |o--o{ game_rounds : context
    classroom_enrollments |o--o{ game_rounds : context
    game_rounds ||--|{ round_questions : has
    contents ||--o{ round_questions : asks
    users ||--o{ user_content_progress : tracks
    contents ||--o{ user_content_progress : tracked
    classroom_enrollments ||--o{ enrollment_content_progress : tracks
    contents ||--o{ enrollment_content_progress : tracked
    users ||--o{ user_level_unlocks : unlocks
    levels ||--o{ user_level_unlocks : unlocked
    users ||--o{ recognition_attempts : makes
    contents ||--o{ recognition_attempts : evaluates
    users ||--o{ refresh_tokens : has
    users ||--o{ password_tokens : has
    users ||--o{ legal_consents : gives
    legal_documents ||--o{ legal_consents : accepted
    users |o--o{ audit_logs : acts
```

---

## 3. Tablas

Convenciones: todas tienen `id uuid PK` salvo que se indique otra clave, y `created_at`. Las que se editan tienen también `updated_at`. Todas las fechas son `timestamptz` salvo `birth_date`. "UK parcial" es un índice único con condición `WHERE`.

### Identidad y sesión

**`users`** ✏️

| Columna | Tipo | Notas |
|---|---|---|
| `user_code` | varchar(10) UK | `KIN-XXXXXX` |
| `first_name`, `last_name` | varchar(80) | `last_name` admite nulo en cuentas de colegio |
| `email` | varchar(254) UK | Se guarda en minúsculas. CHECK: `email = lower(email)` |
| `password_hash` | varchar, nulo | Nulo hasta activar la cuenta |
| `phone` | varchar(20), nulo | |
| `birth_date` | date, nulo | Obligatorio en el registro público |
| `avatar_key` | varchar, nulo | Clave del archivo, no URL |
| `platform_role` | enum | `ADMIN`, `USER` |
| `status` | enum | `ACTIVE`, `SUSPENDED`, `BANNED`, `DELETED` |
| `deleted_at` | nulo | |

**`refresh_tokens`** 🆕

| Columna | Tipo | Notas |
|---|---|---|
| `user_id` | FK | |
| `token_hash` | char(64) UK | SHA-256 |
| `family_id` | uuid, índice | Une las rotaciones de una sesión |
| `expires_at`, `rotated_at`, `revoked_at` | | Las dos últimas, nulas |

**`password_tokens`** 🆕

| Columna | Tipo | Notas |
|---|---|---|
| `user_id` | FK | |
| `purpose` | enum | `RESET`, `ACTIVATION` |
| `token_hash` | char(64) UK | |
| `expires_at`, `used_at` | | |

### Legal

**`legal_documents`** 🆕

| Columna | Tipo | Notas |
|---|---|---|
| `type` | enum | `TERMS_AND_PRIVACY`, `CAMERA` |
| `version` | varchar(20) | UK con `type` |
| `title`, `body` | varchar, text | Markdown |
| `published_at` | nulo | El vigente es el publicado más reciente. Desde que se publica, el documento no se modifica (DEC-45) |

**`legal_consents`** ✏️

| Columna | Tipo | Notas |
|---|---|---|
| `user_id`, `document_id` | FK | Queda registrada la versión exacta |
| `accepted_as` | enum | `SELF`, `LEGAL_GUARDIAN` |
| `accepted_at`, `revoked_at` | | UK parcial `(user_id, document_id)` con `revoked_at IS NULL` |

### Colegios y clases

**`institutions`** ✏️

| Columna | Tipo | Notas |
|---|---|---|
| `code` | varchar(10) UK | `INS-XXXXXX` |
| `name` | varchar(150) | |
| `contact_email` | varchar(254) | CHECK: en minúsculas |
| `logo_key` | varchar, nulo | |
| `status` | enum | `ACTIVE`, `SUSPENDED`, `DELETED` |

Se quitó `admin_user_id`: el administrador es una membresía, y puede haber más de uno.

**`institution_memberships`** 🔁

| Columna | Tipo | Notas |
|---|---|---|
| `institution_id`, `user_id` | FK | UK juntos. Al volver se reactiva la misma fila (DEC-61) |
| `role` | enum | `INSTITUTION_ADMIN`, `TEACHER`, `STUDENT` |
| `status` | enum | `ACTIVE`, `REMOVED` |
| `joined_at`, `ended_at` | | Del periodo actual; los anteriores quedan en auditoría. CHECK: `ended_at >= joined_at` |

CHECK: `status = 'ACTIVE'` solo si `ended_at` es nulo, y al revés. UK `(id, institution_id)`: es el destino de las llaves compuestas de las clases.

**`classrooms`** 🔁

| Columna | Tipo | Notas |
|---|---|---|
| `institution_id` | FK | UK `(id, institution_id)` |
| `code` | varchar(10) UK | `CLS-XXXXXX` |
| `name`, `description` | varchar(120), text | `description` admite nulo |
| `status` | enum | `ACTIVE`, `ARCHIVED` |
| `created_by` | FK users | |

**`classroom_teachers`** 🆕

| Columna | Tipo | Notas |
|---|---|---|
| `classroom_id`, `membership_id` | FK | UK parcial con `removed_at IS NULL` |
| `institution_id` | uuid | Parte de ambas llaves foráneas |
| `assigned_at`, `removed_at` | | Una fila por periodo. CHECK: `removed_at >= assigned_at` |

**`classroom_enrollments`** 🔁

| Columna | Tipo | Notas |
|---|---|---|
| `classroom_id`, `membership_id` | FK | UK juntos; al volver se reactiva la misma fila |
| `institution_id` | uuid | Parte de ambas llaves foráneas |
| `status` | enum | `ACTIVE`, `REMOVED` |
| `enrolled_at`, `ended_at` | | Del periodo actual. CHECK: `ended_at >= enrolled_at` |

CHECK: `status = 'ACTIVE'` solo si `ended_at` es nulo, y al revés.

**`classroom_requests`** 🆕

| Columna | Tipo | Notas |
|---|---|---|
| `classroom_id`, `user_id` | FK | |
| `type` | enum | `JOIN`, `LEAVE` |
| `status` | enum | `PENDING`, `APPROVED`, `REJECTED`, `CANCELLED` |
| `message` | varchar(300), nulo | |
| `resolved_by`, `resolved_at` | nulos | Quien aprobó, rechazó o canceló |

CHECK: ambos son nulos si está `PENDING`, y ambos tienen valor si no.

UK parcial `(classroom_id, user_id, type)` con `status = 'PENDING'`.

**La base impide unir una clase y una membresía de colegios distintos** (DEC-61). `classroom_teachers` y `classroom_enrollments` guardan `institution_id`, con dos llaves foráneas compuestas: `(classroom_id, institution_id)` hacia `classrooms` y `(membership_id, institution_id)` hacia `institution_memberships`. El caso de uso también lo valida, para responder con un error claro, y ambas cosas tienen prueba propia.

### Contenido

**`levels`** ✏️

| Columna | Tipo | Notas |
|---|---|---|
| `code` | enum UK | `BASIC`, `INTERMEDIATE`, `ADVANCED` |
| `name` | varchar(60) | |
| `position` | int UK | |
| `unlock_threshold` | int | 80: porcentaje de este nivel que abre el siguiente |

**`categories`** ✏️

| Columna | Tipo | Notas |
|---|---|---|
| `level_id` | FK | |
| `slug` | varchar(80) UK | CHECK de formato. Sale del primer nombre y no cambia |
| `name`, `description` | varchar(100), text | |
| `position` | int | |

**`contents`** ✏️

| Columna | Tipo | Notas |
|---|---|---|
| `category_id` | FK | De aquí sale el nivel |
| `slug` | varchar(100) UK | CHECK de formato. Fijo desde la primera publicación (DEC-75) |
| `label` | varchar(150) | Texto visible |
| `type` | enum | `LETTER`, `NUMBER`, `WORD`, `PHRASE` |
| `motion` | enum | `STATIC` por defecto, `DYNAMIC` (PEN-15) |
| `supports_camera` | boolean | `false` por defecto |
| `video_key`, `thumbnail_key` | varchar, nulos, UK | Un archivo pertenece a un solo contenido (DEC-77) |
| `status` | enum | `DRAFT`, `PUBLISHED`, `ARCHIVED` |
| `reviewer_name` | varchar(120), nulo | Quien validó la seña |
| `published_at`, `published_by` | nulos | De la última publicación. Se conservan al volver a borrador |
| `position` | int | |

CHECK: si `status = 'PUBLISHED'`, `video_key` y `published_at` no son nulos. En `levels`, `categories`, `contents` y `content_components`, `position > 0`; `unlock_threshold`, de 0 a 100.

**`content_components`** 🆕: señas que forman una frase.

| Columna | Tipo | Notas |
|---|---|---|
| `phrase_id` | FK contents | PK junto con `position` |
| `position` | int | Orden en LSC |
| `component_id` | FK contents | Puede repetirse en la misma frase. CHECK: no es la misma frase |

### Juegos y progreso

**`game_rounds`** 🔁

| Columna | Tipo | Notas |
|---|---|---|
| `user_id`, `level_id` | FK | |
| `game_type` | enum | `PAIRS`, `MULTIPLE_CHOICE`, `SPELLING`, `PHRASE_BUILDER` |
| `assignment_id`, `enrollment_id` | FK, nulos | Ambos con valor en una tarea; ambos nulos en práctica personal (CHECK) |
| `status` | enum | `IN_PROGRESS`, `COMPLETED` |
| `score` | int, nulo | 0 a 100 |
| `started_at`, `expires_at`, `completed_at` | | |

**`round_questions`** 🔁

| Columna | Tipo | Notas |
|---|---|---|
| `round_id` | FK, borrado en cascada | |
| `position` | int | UK con `round_id` |
| `content_id` | FK | |
| `payload` | jsonb | Opciones, cartas o fichas, con sus identificadores |
| `first_try_correct`, `second_try_correct` | boolean, nulos | |
| `failed_matches` | int | Solo Parejas |
| `points` | int, nulo | 0 a 100 |
| `elapsed_ms`, `answered_at` | nulos | |

`payload` contiene la solución: **nunca se devuelve completo al cliente**.

**`user_content_progress`** ✅ y **`enrollment_content_progress`** 🆕

| Columna | Tipo | Notas |
|---|---|---|
| `user_id` o `enrollment_id` | FK | UK con `content_id` |
| `content_id` | FK | |
| `total_attempts`, `correct_attempts` | int | CHECK: 0 ≤ correctos ≤ totales |
| `mastered_at` | nulo | Reemplaza al booleano `mastered` y dice cuándo |
| `last_practiced_at` | nulo | |

**`user_level_unlocks`** 🆕: `user_id` + `level_id` (PK) y `unlocked_at`. El nivel básico no necesita fila.

**`assignments`** 🆕

| Columna | Tipo | Notas |
|---|---|---|
| `classroom_id`, `level_id` | FK | |
| `title`, `instructions` | varchar(150), text | |
| `position` | int | UK parcial con `classroom_id`, solo activas |
| `due_at` | | |
| `min_score` | int | 0 a 100, por defecto 70 |
| `required_games` | arreglo de `game_type` | Fijado al crear |
| `status` | enum | `ACTIVE`, `ARCHIVED` |
| `created_by` | FK users | |

**`assignment_results`** 🆕

| Columna | Tipo | Notas |
|---|---|---|
| `assignment_id`, `enrollment_id` | FK | UK juntos |
| `score` | int | Promedio de las mejores rondas |
| `passed_at` | nulo | Comparado con `due_at` indica si fue tarde |

**`recognition_attempts`** 🆕

| Columna | Tipo | Notas |
|---|---|---|
| `user_id`, `content_id` | FK | |
| `predicted_slug` | varchar, nulo | |
| `confidence` | numeric(4,3), nulo | |
| `is_match`, `is_simulated` | boolean | |
| `feedback_code` | varchar(30) | |
| `latency_ms` | int, nulo | |

No guarda coordenadas, imágenes ni video.

### Auditoría

**`audit_logs`** 🆕

| Columna | Tipo | Notas |
|---|---|---|
| `actor_user_id` | FK, nulo | Nulo si fue el sistema |
| `action` | varchar(60) | `institution.suspended`, `request.approved` |
| `entity_type`, `entity_id` | varchar, uuid | |
| `institution_id` | uuid, nulo, índice | |
| `metadata` | jsonb | Sin secretos |

Solo se agregan filas: un trigger rechaza `UPDATE`, `DELETE` y `TRUNCATE` (DEC-47).

---

## 4. Reglas de borrado

- Personas, colegios, clases y contenidos **no se borran físicamente**: cambian de estado.
- Las llaves foráneas usan `RESTRICT`, salvo `round_questions`, que se borra con su ronda.
- Solo se borran físicamente las rondas sin terminar y los tokens vencidos.

## 5. Índices mínimos además de las claves

- `institution_memberships (user_id, status)`
- `classrooms (institution_id)`, `classroom_teachers (membership_id)` y `classroom_enrollments (membership_id)`
- `classroom_requests (classroom_id, status)` y `classroom_requests (user_id)`
- `categories (level_id, position)`, `contents (category_id, status)` y `content_components (component_id)`
- `user_content_progress (content_id)`
- `game_rounds (user_id, status, completed_at)` y `game_rounds (assignment_id, enrollment_id)`
- `audit_logs (institution_id, created_at)`

## 6. Datos iniciales

| Seed | Contenido | Entorno |
|---|---|---|
| `admin` | Administrador general desde variables de entorno | Todos |
| `catalog` | 3 niveles, categorías base y el abecedario (27 letras con Ñ) en `DRAFT` | Todos |
| `legal` | Documentos legales v1.0 | Todos |
| `demo` | Colegio, profesores, estudiantes, clases y tareas ficticias | Desarrollo; en producción solo con orden explícita |

Todos se pueden ejecutar varias veces sin duplicar datos. Las letras pasan a `PUBLISHED` cuando se cargan y revisan sus videos.
