# Matriz de Pruebas de Permisos — 4 Roles (Kinesia)

**Alcance:** Pruebas de control de acceso (RBAC + aislamiento por colegio/clase) alineadas con el **Modelo de Datos (24 tablas)** y el contrato de la API (`/api/v1`).

---

## 1. Representación de los 4 roles en el Modelo de Datos

En el modelo de datos actual, **una persona tiene una sola cuenta** (`users`) y conserva su espacio personal de aprendizaje. Los roles se dividen en dos niveles:

| Rol funcional | Representación en BD | Alcance |
| :--- | :--- | :--- |
| **Estudiante** | `users.platform_role = 'USER'` (independiente) o `institution_memberships.role = 'STUDENT'` + `classroom_enrollments.status = 'ACTIVE'` | Su propia cuenta, progreso personal y clases donde está inscrito. |
| **Profesor** | `institution_memberships.role = 'TEACHER'` (`status = 'ACTIVE'`) + `classroom_teachers` (`removed_at IS NULL`) | Su espacio personal + **solo las clases asignadas** en su colegio. |
| **Institución** | `institution_memberships.role = 'INSTITUTION_ADMIN'` (`status = 'ACTIVE'`) | Su espacio personal + gestión completa de **su propio colegio**. |
| **Super Usuario** | `users.platform_role = 'ADMIN'` | Acceso global a la plataforma; sus acciones administrativas quedan en `audit_logs`. |

> **Regla crítica:** Los roles y estados se validan en el servidor desde la base de datos en cada petición (no se confía en campos enviados por el cliente ni solo en el JWT).

**Convenciones de la tabla:**
- ✅ `200` / `201` / `204` — Permitido
- ❌ `401` — No autenticado (sin token o token inválido)
- ❌ `403` — Autenticado pero sin permiso (o cuenta/colegio/nivel bloqueado)
- ❌ `404` — Recurso inexistente o de otro colegio (no revela existencia)
- ❌ `409` — Conflicto de estado o regla de negocio

---

## 2. Tabla de Pruebas de Permisos por Módulo

### A. Identidad, Sesión y Legal (`users`, `refresh_tokens`, `password_tokens`, `legal_documents`, `legal_consents`)

| ID | Acción / Endpoint | Sin sesión | Estudiante | Profesor | Institución | Super Usuario | Estado QA |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **P-01** | Consultar salud del servicio (`GET /health`) | ✅ `200` | ✅ `200` | ✅ `200` | ✅ `200` | ✅ `200` | [ ] |
| **P-02** | Consultar documentos legales vigentes (`GET /legal/documents/current`) | ✅ `200` | ✅ `200` | ✅ `200` | ✅ `200` | ✅ `200` | [ ] |
| **P-03** | Registro público (`POST /auth/register`) — solo crea `USER` | ✅ `201` | ✅ `201` | ✅ `201` | ✅ `201` | ✅ `201` | [ ] |
| **P-04** | Iniciar sesión (`POST /auth/login`) y recuperar contraseña (`POST /auth/forgot-password`) | ✅ `200`/`202` | ✅ `200`/`202` | ✅ `200`/`202` | ✅ `200`/`202` | ✅ `200`/`202` | [ ] |
| **P-05** | Ver y editar perfil propio (`GET /auth/me`, `PATCH /users/me`, `POST /users/me/uploads`) | ❌ `401` | ✅ `200`/`201` (propio) | ✅ `200`/`201` (propio) | ✅ `200`/`201` (propio) | ✅ `200`/`201` (propio) | [ ] |
| **P-06** | Cambiar contraseña propia (`POST /users/me/password`) y cerrar sesiones (`POST /auth/logout-all`) | ❌ `401` | ✅ `200`/`204` | ✅ `200`/`204` | ✅ `200`/`204` | ✅ `200`/`204` | [ ] |
| **P-07** | Eliminar cuenta propia (`DELETE /users/me` → borrado lógico `status = DELETED`) | ❌ `401` | ✅ `204` | ✅ `204` | ✅ `204` (`409` si es último admin colegio) | ✅ `204` (`409` si es último `ADMIN`) | [ ] |
| **P-08** | Ver, aceptar y revocar consentimiento de cámara (`GET/POST/DELETE /legal/consents*`) | ❌ `401` | ✅ `200`/`201`/`204` | ✅ `200`/`201`/`204` | ✅ `200`/`201`/`204` | ✅ `200`/`201`/`204` | [ ] |
| **P-09** | Listar todas las cuentas (`GET /admin/users`) | ❌ `401` | ❌ `403` | ❌ `403` | ❌ `403` | ✅ `200` | [ ] |
| **P-10** | Suspender, banear, reactivar o eliminar cuenta ajena (`PATCH /admin/users/:id/status`, `DELETE /admin/users/:id`) | ❌ `401` | ❌ `403` | ❌ `403` | ❌ `403` | ✅ `200`/`204` (`409` propia cuenta) | [ ] |

---

### B. Colegios y Membresías (`institutions`, `institution_memberships`)

| ID | Acción / Endpoint | Sin sesión | Estudiante | Profesor | Institución | Super Usuario | Estado QA |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **P-11** | Listar, crear, editar, suspender, reactivar o eliminar colegios (`GET/POST/PATCH/DELETE /admin/institutions*`) | ❌ `401` | ❌ `403` | ❌ `403` | ❌ `403` | ✅ `200`/`201`/`204` | [ ] |
| **P-12** | Regenerar enlace de activación del colegio (`POST /admin/institutions/:id/activation-link`) | ❌ `401` | ❌ `403` | ❌ `403` | ❌ `403` | ✅ `200` | [ ] |
| **P-13** | Ver información, resumen y cambiar logo del colegio (`GET/PATCH /institutions/:id`, `GET .../overview`, `POST .../uploads`) | ❌ `401` | ❌ `403` | ❌ `403` | ✅ `200`/`201` (**solo su colegio**) | ✅ `200`/`201` | [ ] |
| **P-14** | Listar miembros del colegio (`GET /institutions/:id/members`) | ❌ `401` | ❌ `403` | ❌ `403` | ✅ `200` (**solo su colegio**) | ✅ `200` | [ ] |
| **P-15** | Nombrar o retirar profesores por código `KIN-` (`POST/DELETE /institutions/:id/teachers*`) | ❌ `401` | ❌ `403` | ❌ `403` | ✅ `201`/`204` (**solo su colegio**) | ✅ `201`/`204` | [ ] |

---

### C. Clases y Solicitudes (`classrooms`, `classroom_teachers`, `classroom_enrollments`, `classroom_requests`)

| ID | Acción / Endpoint | Sin sesión | Estudiante | Profesor | Institución | Super Usuario | Estado QA |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **P-16** | Ver mis clases donde estudio o enseño (`GET /classrooms/me`) | ❌ `401` | ✅ `200` | ✅ `200` | ✅ `200` | ✅ `200` | [ ] |
| **P-17** | Listar clases de un colegio (`GET /institutions/:id/classrooms`) | ❌ `401` | ❌ `403` | ✅ `200` (**solo las suyas**) | ✅ `200` (**todas las de su colegio**) | ✅ `200` | [ ] |
| **P-18** | Crear una clase (`POST /institutions/:id/classrooms` → genera `CLS-`) | ❌ `401` | ❌ `403` | ✅ `201` (queda asignado) | ✅ `201` (su colegio) | ✅ `201` | [ ] |
| **P-19** | Ver, editar o archivar una clase (`GET/PATCH /classrooms/:id`, `POST .../archive`) | ❌ `401` | ❌ `403` | ✅ `200`/`204` (**solo sus clases**) | ✅ `200`/`204` (su colegio) | ✅ `200`/`204` | [ ] |
| **P-20** | Asignar o cambiar profesores de una clase (`PUT /classrooms/:id/teachers`) | ❌ `401` | ❌ `403` | ❌ `403` | ✅ `200` (**solo su colegio**) | ✅ `200` | [ ] |
| **P-21** | Solicitar ingreso (`JOIN` con `CLS-`), salida (`LEAVE`), ver o cancelar solicitudes propias (`POST/GET/DELETE /classroom-requests*`) | ❌ `401` | ✅ `201`/`200`/`204` | ✅ `201`/`200`/`204` (como persona) | ✅ `201`/`200`/`204` (como persona) | ✅ `201`/`200`/`204` | [ ] |
| **P-22** | Listar, aprobar o rechazar solicitudes de una clase (`GET /classrooms/:id/requests`, `POST /classroom-requests/:id/approve\|reject`) | ❌ `401` | ❌ `403` | ✅ `200` (**solo sus clases**) | ✅ `200` (su colegio) | ✅ `200` | [ ] |
| **P-23** | Listar o retirar estudiantes de una clase (`GET /classrooms/:id/students`, `DELETE /classrooms/:id/students/:enrollmentId`) | ❌ `401` | ❌ `403` | ✅ `200`/`204` (**solo sus clases**) | ✅ `200`/`204` (su colegio) | ✅ `200`/`204` | [ ] |

---

### D. Contenido LSC (`levels`, `categories`, `contents`, `content_components`)

| ID | Acción / Endpoint | Sin sesión | Estudiante | Profesor | Institución | Super Usuario | Estado QA |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **P-24** | Ver niveles, categorías y diccionario publicado (`GET /levels`, `/categories`, `/contents`, `/contents/:id`) | ❌ `401` | ✅ `200` (solo `PUBLISHED`) | ✅ `200` (solo `PUBLISHED`) | ✅ `200` (solo `PUBLISHED`) | ✅ `200` | [ ] |
| **P-25** | Marcar contenido como practicado (`POST /contents/:id/practice`) | ❌ `401` | ✅ `204` | ✅ `204` | ✅ `204` | ✅ `204` | [ ] |
| **P-26** | Crear/editar categorías y contenidos en borrador, subir videos, publicar o archivar (`GET/POST/PATCH /admin/categories`, `/admin/contents*`, `/admin/uploads`) | ❌ `401` | ❌ `403` | ❌ `403` | ❌ `403` | ✅ `200`/`201`/`204` | [ ] |

---

### E. Juegos, Tareas, Progreso y Cámara (`game_rounds`, `round_questions`, `user_content_progress`, `enrollment_content_progress`, `user_level_unlocks`, `assignments`, `assignment_results`, `recognition_attempts`)

| ID | Acción / Endpoint | Sin sesión | Estudiante | Profesor | Institución | Super Usuario | Estado QA |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **P-27** | Crear, consultar y responder rondas personales (`POST/GET /game-rounds*`) | ❌ `401` | ✅ `201`/`200` (si nivel desbloqueado; si no `403`) | ✅ `201`/`200` | ✅ `201`/`200` | ✅ `201`/`200` | [ ] |
| **P-28** | Ver progreso personal (`GET /progress/me` → `user_content_progress`) | ❌ `401` | ✅ `200` (propio) | ✅ `200` (propio) | ✅ `200` (propio) | ✅ `200` (propio) | [ ] |
| **P-29** | Ver tareas propias de su clase (`GET /classrooms/:id/assignments/me`) | ❌ `401` | ✅ `200` (**solo si está inscrito**) | ❌ `403` | ❌ `403` | ❌ `403` (salvo inscrito) | [ ] |
| **P-30** | Crear, editar, ordenar o archivar tareas (`POST /classrooms/:id/assignments`, `PATCH/archive /assignments/:id`) | ❌ `401` | ❌ `403` | ✅ `201`/`200`/`204` (**solo sus clases**) | ✅ `201`/`200`/`204` (su colegio) | ✅ `201`/`200`/`204` | [ ] |
| **P-31** | Ver resultados de tareas y progreso de clase (`GET /assignments/:id/results`, `GET /classrooms/:id/progress`) | ❌ `401` | ❌ `403` | ✅ `200` (**solo sus clases**) | ✅ `200` (su colegio) | ✅ `200` | [ ] |
| **P-32** | Ver detalle de progreso de un estudiante en el colegio (`GET /institutions/:id/students/:membershipId/progress` → `enrollment_content_progress`) | ❌ `401` | ❌ `403` | ✅ `200` (**solo sus estudiantes en ese colegio, nunca práctica personal**) | ✅ `200` (**solo su colegio, nunca práctica personal**) | ✅ `200` | [ ] |
| **P-33** | Evaluar seña por cámara (`POST /recognition/evaluate` y `GET /recognition/status`) | ❌ `401` | ✅ `200` (`403` sin consentimiento `CAMERA`) | ✅ `200` (con consentimiento) | ✅ `200` (con consentimiento) | ✅ `200` (con consentimiento) | [ ] |

---

### F. Auditoría (`audit_logs`)

| ID | Acción / Endpoint | Sin sesión | Estudiante | Profesor | Institución | Super Usuario | Estado QA |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: | :---: |
| **P-34** | Consultar auditoría de un colegio (`GET /institutions/:id/audit-logs`) | ❌ `401` | ❌ `403` | ❌ `403` | ✅ `200` (**solo su colegio**) | ✅ `200` | [ ] |
| **P-35** | Consultar auditoría global y métricas globales (`GET /admin/audit-logs`, `GET /admin/overview`) | ❌ `401` | ❌ `403` | ❌ `403` | ❌ `403` | ✅ `200` | [ ] |
| **P-36** | Intentar modificar o borrar `audit_logs` (regla de inmutabilidad — trigger SQL) | ❌ No existe endpoint | ❌ Rechazado | ❌ Rechazado | ❌ Rechazado | ❌ Rechazado (incluso en BD) | [ ] |

---

## 3. Casos Especiales y Pruebas Negativas Obligatorias

| ID | Escenario crítico del Modelo de Datos | Resultado esperado | Estado QA |
| :--- | :--- | :--- | :---: |
| **N-01** | **Inyección de rol al registrarse:** enviar `platformRole: "ADMIN"` o `role: "TEACHER"` en `POST /auth/register`. | `400 VALIDATION_ERROR` (campo no permitido). | [ ] |
| **N-02** | **Menor de 18 sin acudiente:** registrar `birth_date` menor de 18 años con `guardianDeclaration: false` u omitido. | `400 GUARDIAN_DECLARATION_REQUIRED`; no crea fila en `users` ni en `legal_consents`. | [ ] |
| **N-03** | **Cuenta bloqueada con JWT vigente:** `ADMIN` cambia `users.status` a `SUSPENDED` o `BANNED` mientras el usuario tiene sesión abierta. | La siguiente petición falla de inmediato con `403 ACCOUNT_SUSPENDED` o `403 ACCOUNT_BANNED`. | [ ] |
| **N-04** | **Aislamiento multi-colegio:** `INSTITUTION_ADMIN` o `TEACHER` del Colegio A intenta acceder a clases, estudiantes, solicitudes o logs del Colegio B. | `403` o `404` sin exponer datos del Colegio B. | [ ] |
| **N-05** | **Múltiples roles por persona:** usuario es `TEACHER` en Colegio A y `STUDENT` en Colegio B. | Tiene permisos de profesor solo en Colegio A, de estudiante solo en Colegio B, y su progreso personal intacto. | [ ] |
| **N-06** | **Colegio suspendido (`institutions.status = 'SUSPENDED'`):** miembros del Colegio A operan en Colegio A vs su espacio personal / Colegio B. | Colegio A → `403 INSTITUTION_SUSPENDED`. Espacio personal y Colegio B → `200 OK`. | [ ] |
| **N-07** | **Profesor en clase ajena del mismo colegio:** Profesor 1 intenta aprobar solicitudes, editar o ver progreso de una clase asignada solo a Profesor 2. | `403` o `404`. | [ ] |
| **N-08** | **Separación de progresos (`user_content_progress` vs `enrollment_content_progress`):** Profesor consulta avance de un estudiante que practicó solo en casa pero no hizo tareas de la clase. | El profesor ve `0 %` en clase y **nunca** ve práctica personal, `phone` ni `birth_date`. | [ ] |
| **N-09** | **Estudiante retirado (`classroom_enrollments.status = 'REMOVED'`):** intenta ver o jugar tareas de esa clase. | `403`; al salir de la última clase, su membresía pasa a `REMOVED`. | [ ] |
| **N-10** | **Protección del último administrador:** el último `ADMIN` de la plataforma o el último `INSTITUTION_ADMIN` de un colegio intenta eliminar su cuenta. | `409 LAST_ADMINISTRATOR`. | [ ] |
| **N-11** | **Ronda ajena (`game_rounds`):** Usuario B intenta consultar o responder el `roundId` del Usuario A. | `404 NOT_FOUND` (y el `payload` nunca devuelve la respuesta correcta al cliente). | [ ] |
| **N-12** | **Contenido en borrador (`contents.status = 'DRAFT'`):** Estudiante, Profesor o Institución intenta consultar o practicar una seña no publicada. | No aparece en listados y `GET /contents/:id` responde `404`. | [ ] |
| **N-13** | **Clave interna de FastAPI (`POST /v1/recognize`):** cualquier rol intenta llamar a Python sin `X-Internal-API-Key` o con clave incorrecta. | `401 Unauthorized` (el navegador nunca debe llamar directamente a FastAPI). | [ ] |
