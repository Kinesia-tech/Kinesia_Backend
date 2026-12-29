# Guía de integración para el frontend

Contrato entre `Kinesia_Frontend` y la API de NestJS, para el equipo y sus agentes de IA.

**Estado:** contrato de diseño. Cada etapa del backend confirma su parte y, cuando la API esté corriendo, el detalle exacto está en `/api/docs`. Si algo no coincide, avisa al encargado del backend antes de adaptarlo por tu cuenta.

---

## 1. Lo que cambia en el frontend

Comparado con `feat/frontend-spa-layered-architecture` (commit `5baea80`).

| Hoy en el frontend | Con la API | Qué hacer |
|---|---|---|
| `AppUser.role` único | `platformRole` + lista de `memberships` | Agregar un selector de espacio: personal o cada colegio |
| Rutas por un solo rol | El rol depende del espacio elegido | Adaptar `RoleGuard` |
| Contraseñas y sesión en `localStorage` | Token en memoria y cookie httpOnly | Eliminar `kinesia:v1:accounts` y `kinesia:v1:session` |
| `name` | `firstName`, `lastName` | Actualizar registro y perfil |
| Registro con `level` | Todos empiezan en básico | Quitar el campo |
| Registro sin edad ni términos | `birthDate`, `acceptTerms`, `guardianDeclaration` | Agregar los campos |
| `Course` con `lessons` | `Level` → `Category` → `Content` | "Primeros saludos" o "Familia" son categorías |
| Cursos de staff `LSC-` | Clases `CLS-` | Llamarlas "clases" |
| Códigos `COL-`, `ADM-` | `INS-`; toda persona usa `KIN-` | Ajustar |
| `basic`, `Principiante`, `Básico` | `BASIC`, `INTERMEDIATE`, `ADVANCED` | Un solo mapa de etiquetas |
| Vincular estudiante por código | El estudiante solicita y el profesor aprueba | Cambiar la pantalla y agregar solicitudes |
| Códigos fijos `KIN-P284A`, `COL-3812` | IDs de la membresía activa | Eliminarlos |
| Memoria con 6 parejas | 7 parejas | Ajustar la cuadrícula a 14 cartas |
| Juegos de 8 o 5 preguntas, corregidos en el navegador | 7 preguntas, corregidas por la API | Quitar la lógica de corrección |
| `ProgressRepository.saveHistory` | La API registra el progreso | Quitar la escritura; solo consultar |
| `cameraConsentAccepted: true` por defecto | El consentimiento inicia **sin aceptar** | Pedirlo antes de encender la cámara |
| Subtítulos y velocidad del video | Siguen en `localStorage` | Sin cambios |
| `VITE_API_URL` con puerto 8000 | Puerto 3000 | 8000 es Python, que nunca se llama desde el navegador |

---

## 2. Conexión y sesión

| Entorno | `VITE_API_URL` |
|---|---|
| Local | `http://localhost:3000` |
| Producción | La misma dirección del frontend, con la regla de Amplify |

Regla de reescritura en Amplify: origen `/api/<*>`, destino `https://<api>/api/<*>`, tipo `200`. Debe ir **antes** de la regla de la SPA. Sin ella, Safari puede bloquear la cookie y la sesión se pierde al recargar.

### Flujo

1. `POST /auth/login` o `/auth/register` devuelve `accessToken` y crea la cookie.
2. Guarda `accessToken` **en memoria** y envíalo como `Authorization: Bearer`.
3. Al abrir o recargar la aplicación, llama `POST /auth/refresh` con `withCredentials: true`. Si da 401, no hay sesión.
4. Si una petición da 401, haz **un solo** refresh compartido entre las peticiones en curso y repítelas una vez.
5. Si el refresh falla, limpia la sesión y ve a login.
6. Un **403 no se resuelve con refresh**. Revisa `code`.

`/auth/refresh` y `/auth/logout` exigen que el `Origin` esté en `CORS_ORIGINS`. El navegador lo envía solo; si usas otro puerto o dominio, pide que lo agreguen (DEC-50).

Cada refresh cambia la cookie. Dos pestañas pueden hacerlo a la vez (10 segundos de tolerancia); después, reutilizar una cookie anterior cierra esa sesión. Tras `logout-all` o un cambio de contraseña, un `accessToken` ya emitido sirve hasta vencer (máximo 15 minutos): bórralo de la memoria.

### Errores

Todos tienen `statusCode`, `code`, `message`, `details`, `path` y `timestamp`. Usa `code` para decidir y `message` para mostrar.

| `code` | Qué hacer |
|---|---|
| `VALIDATION_ERROR` | Mostrar `details` por campo |
| `INVALID_CREDENTIALS` | Mensaje en el login |
| `ACCOUNT_SUSPENDED`, `ACCOUNT_BANNED` | Cerrar sesión y explicar |
| `GUARDIAN_DECLARATION_REQUIRED` | Mostrar la casilla del representante legal |
| `INVALID_OR_EXPIRED_LINK` | Ofrecer pedir otro enlace |
| `TERMS_NOT_AVAILABLE` | "Registro disponible pronto" |
| `ORIGIN_NOT_ALLOWED` | Error de configuración: avisar al encargado del backend |
| `STORAGE_UNAVAILABLE` | "No pudimos guardar la imagen". Permitir reintentar |
| `DOCUMENT_NOT_CURRENT` | Volver a pedir los documentos y mostrar la versión nueva |
| `LAST_ADMINISTRATOR`, `LAST_INSTITUTION_ADMIN`, `OWN_ACCOUNT`, `ACCOUNT_DELETED` | Mensaje |
| `INSTITUTION_SUSPENDED` | Volver al espacio personal |
| `PERSON_NOT_FOUND`, `ALREADY_MEMBER`, `ACTIVE_STUDENT` | Mensaje al nombrar un profesor |
| `ACCOUNT_NOT_ACTIVE`, `ALREADY_ACTIVATED`, `SEVERAL_PENDING_ADMINISTRATORS`, `INSTITUTION_DELETED`, `INSTITUTION_WITHOUT_ADMIN` | Mensaje al administrar colegios |
| `CONTENT_WITHOUT_VIDEO`, `SLUG_TAKEN`, `SLUG_AND_TYPE_FIXED`, `CATEGORY_TAKEN` | Mensaje al administrar contenido |
| `PHRASE_NOT_READY` | Mensaje. `details.unpublished` trae las señas sin publicar: `{ id, slug, label }[]` |
| `CONTENT_IN_PUBLISHED_PHRASE` | Mensaje. `details.phrases` trae las frases que usan la seña: `{ id, slug, label }[]` |
| `CATALOG_NOT_LOADED` | Error de configuración: avisar al encargado del backend |
| `LEVEL_LOCKED`, `ASSIGNMENT_LOCKED` | Mostrar qué falta |
| `NOT_ENOUGH_CONTENT` | "Disponible pronto" |
| `CAMERA_CONSENT_REQUIRED` | Abrir el aviso de cámara |
| `CLASSROOM_CODE_NOT_FOUND`, `ALREADY_ENROLLED`, `STAFF_CANNOT_JOIN` | Mensaje al pedir entrar a una clase |
| `REQUEST_ALREADY_RESOLVED` | Mensaje y volver a cargar las solicitudes |
| `CLASSROOM_HAS_STUDENTS`, `CLASSROOM_ARCHIVED` | Mensaje al administrar una clase |
| `EMAIL_TAKEN`, `REQUEST_ALREADY_PENDING` | Mensaje |
| `TOO_MANY_REQUESTS` | Pedir que espere |

`details` de `VALIDATION_ERROR` es una lista con la ruta del campo, en notación de puntos si está anidado, y sus mensajes (DEC-41):

```json
{
  "statusCode": 400,
  "code": "VALIDATION_ERROR",
  "message": "Los datos enviados no son válidos.",
  "details": [{ "field": "role", "messages": ["Este campo no está permitido."] }],
  "path": "/api/v1/auth/register",
  "timestamp": "2026-12-23T15:00:00.000Z"
}
```

Si un error no tiene un código propio, `code` es el genérico de su estado: `BAD_REQUEST`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `PAYLOAD_TOO_LARGE`, `TOO_MANY_REQUESTS`, `SERVICE_UNAVAILABLE` o `INTERNAL_ERROR`. En esos casos `details` es `null`.

---

## 3. Tipos

```ts
type PlatformRole = 'ADMIN' | 'USER'
type MembershipRole = 'INSTITUTION_ADMIN' | 'TEACHER' | 'STUDENT'
type AccountStatus = 'ACTIVE' | 'SUSPENDED' | 'BANNED' | 'DELETED'
type LevelCode = 'BASIC' | 'INTERMEDIATE' | 'ADVANCED'
type ContentType = 'LETTER' | 'NUMBER' | 'WORD' | 'PHRASE'
type Motion = 'STATIC' | 'DYNAMIC'
type GameType = 'PAIRS' | 'MULTIPLE_CHOICE' | 'SPELLING' | 'PHRASE_BUILDER'
type AssignmentStatus =
  'LOCKED' | 'PENDING' | 'IN_PROGRESS' | 'OVERDUE' | 'PASSED' | 'PASSED_LATE'

interface Page<T> { items: T[]; page: number; pageSize: number; total: number }

interface Me {
  id: string
  userCode: string            // KIN-XXXXXX
  firstName: string
  lastName: string | null
  email: string
  phone: string | null
  birthDate: string | null    // YYYY-MM-DD
  avatarUrl: string | null    // vence en 15 minutos: no la guardes
  platformRole: PlatformRole
  memberships: Membership[]   // solo las activas
  cameraConsent: boolean
}

interface Membership {
  id: string
  role: MembershipRole
  institution: {
    id: string; code: string; name: string
    logoUrl: string | null; status: 'ACTIVE' | 'SUSPENDED'
  }
}

interface Institution {
  id: string
  code: string                // INS-XXXXXX
  name: string
  contactEmail: string
  logoUrl: string | null      // vence en 15 minutos
  status: 'ACTIVE' | 'SUSPENDED' | 'DELETED'
  createdAt: string
}

interface InstitutionAdministrator {
  membershipId: string
  userCode: string
  firstName: string
  lastName: string | null
  email: string
  status: AccountStatus
  pendingActivation: boolean  // aún no abre su enlace: se puede renovar
  joinedAt: string
}

interface Member {
  membershipId: string
  role: MembershipRole
  joinedAt: string            // inicio del periodo actual
  userCode: string
  firstName: string
  lastName: string | null
}

interface Classroom {           // para sus profesores y el colegio
  id: string
  institutionId: string
  code: string                // CLS-XXXXXX, para compartir
  name: string
  description: string | null
  status: 'ACTIVE' | 'ARCHIVED'
  teachers: { membershipId: string; userCode: string; firstName: string; lastName: string | null }[]
  studentCount: number
  pendingRequestCount: number
  createdAt: string
}

interface MyClassroom {
  id: string
  name: string
  description: string | null
  role: 'TEACHER' | 'STUDENT'
  code: string | null         // null para estudiantes
  institution: { id: string; name: string }
  teachers: { firstName: string; lastName: string | null }[]
  leaveRequested: boolean     // pidió salir y espera respuesta
}

interface ClassroomStudent {
  enrollmentId: string
  membershipId: string
  userCode: string
  firstName: string
  lastName: string | null
  enrolledAt: string
}

interface ClassroomRequest {
  id: string
  type: 'JOIN' | 'LEAVE'
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | 'CANCELLED'
  message: string | null
  createdAt: string
  resolvedAt: string | null
}

interface MyClassroomRequest extends ClassroomRequest {
  classroom: { id: string; name: string }
  institution: { id: string; name: string }
}

interface ClassroomRequestForReview extends ClassroomRequest {
  person: { userCode: string; firstName: string; lastName: string | null }
}

interface AuthResponse { accessToken: string; user: Me }

interface LegalDocument {
  id: string
  type: 'TERMS_AND_PRIVACY' | 'CAMERA'
  version: string
  title: string
  body: string                // Markdown
  publishedAt: string
}

interface Consent {
  type: 'TERMS_AND_PRIVACY' | 'CAMERA'
  version: string
  acceptedAs: 'SELF' | 'LEGAL_GUARDIAN'
  acceptedAt: string
  revokedAt: string | null
}

interface AdminUser {
  id: string
  userCode: string
  firstName: string
  lastName: string | null
  email: string
  platformRole: PlatformRole
  status: AccountStatus
  createdAt: string
  deletedAt: string | null
}

interface Content {
  id: string
  slug: string
  label: string
  type: ContentType
  motion: Motion
  supportsCamera: boolean
  levelCode: LevelCode
  category: { id: string; name: string }
  videoUrl: string            // vence en 60 minutos
  thumbnailUrl: string | null
  progress: { practiced: boolean; mastered: boolean }
  components?: { position: number; contentId: string; label: string }[]  // solo en PHRASE
}

interface AdminContent extends Omit<Content, 'videoUrl' | 'progress' | 'components'> {
  videoUrl: string | null
  components: { position: number; contentId: string; label: string }[]
  status: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED'
  reviewerName: string | null
  publishedAt: string | null  // con valor: el slug y el tipo ya no cambian
  position: number            // orden dentro de su categoría
  createdAt: string
  updatedAt: string
}

interface Category {
  id: string
  slug: string
  name: string
  description: string | null
  position: number
  levelCode: LevelCode
  totalContents: number
  practicedContents: number
  masteredContents: number
}

interface AdminCategory extends Omit<Category, 'totalContents' | 'practicedContents' | 'masteredContents'> {
  draftCount: number
  publishedCount: number
  archivedCount: number
}

interface LevelSummary {
  id: string
  code: LevelCode
  name: string
  unlocked: boolean           // llega en la etapa 7: hoy no viene
  totalContents: number
  practicedContents: number
  masteredContents: number
  masteredPercent: number     // redondeado hacia abajo
  games: { type: GameType; available: boolean }[]  // llega en la etapa 7: hoy no viene
}
```

**`LevelSummary` está incompleto hasta la etapa 7.** `unlocked` y `games` no vienen en la respuesta: no supongas un valor. Mientras tanto, muestra los niveles sin candado y no ofrezcas juegos. Los totales cuentan solo lo publicado, y `masteredContents` será 0 hasta que existan las rondas.

Las URL de archivos **vencen**. No las guardes: si un video falla por vencido, vuelve a pedir el contenido.

---

## 4. Endpoints

Prefijo: `/api/v1`. **Acceso:** 🌐 público · 👤 con sesión · 🎓 estudiante de la clase · 👩‍🏫 profesor de la clase o colegio · 🏫 colegio · 🛡️ administrador general, que también puede usar los de 👩‍🏫 y 🏫.

### Salud

| Método y ruta | Acceso | Entrada → salida |
|---|---|---|
| `GET /health` | 🌐 | → `{ "status": "ok", "database": "up" }`, o `503 SERVICE_UNAVAILABLE` con `details: { "database": "down" }`. No cuenta para el límite de intentos (DEC-42) |

### Sesión y cuenta

| Método y ruta | Acceso | Entrada → salida |
|---|---|---|
| `POST /auth/register` | 🌐 | Ver abajo → `201 AuthResponse` |
| `POST /auth/login` | 🌐 | `{ email, password }` → `AuthResponse` |
| `POST /auth/refresh` | cookie | → `AuthResponse` |
| `POST /auth/logout` | cookie | → `204` |
| `POST /auth/logout-all` | 👤 | → `204` |
| `GET /auth/me` | 👤 | → `Me` |
| `POST /auth/forgot-password` | 🌐 | `{ email }` → `202` siempre |
| `POST /auth/reset-password` | 🌐 | `{ token, newPassword }` → `204` |
| `POST /auth/activate` | 🌐 | `{ token, newPassword, acceptTerms }` → `204` |
| `PATCH /users/me` | 👤 | `{ firstName?, lastName?, phone?, avatarKey? }` → `Me` |
| `POST /users/me/password` | 👤 | `{ currentPassword, newPassword }` → `AuthResponse` |
| `DELETE /users/me` | 👤 | `{ password }` → `204` |
| `POST /users/me/uploads` | 👤 | `{ contentType, sizeBytes }` → `{ uploadUrl, key }` |

Registro:

```json
{
  "firstName": "Ana",
  "lastName": "Pérez",
  "email": "ana@example.com",
  "password": "minimo-8",
  "birthDate": "2013-05-20",
  "acceptTerms": true,
  "guardianDeclaration": true
}
```

Todos los campos son obligatorios, salvo `guardianDeclaration`. Contraseña: de 8 a 128 caracteres. `birthDate` no puede ser futura; "hoy" es la fecha de Colombia.

`guardianDeclaration` es obligatorio y verdadero si la persona es menor de 18. Muestra la casilla según la fecha; el servidor lo vuelve a comprobar.

`memberships` trae solo las activas. Incluye los colegios suspendidos, con `status: 'SUSPENDED'`, para que el selector de espacio los muestre bloqueados. Los eliminados no aparecen.

`/auth/forgot-password` tarda siempre unos 2 segundos: muestra un indicador de carga. `/auth/reset-password` y `/auth/activate` no inician sesión: lleva a la persona al login.

Login, recuperación y los dos enlaces permiten 5 intentos por minuto cada uno.

Rutas del frontend que usarán los correos: `/reset-password?token=…` y `/activate?token=…`.

**Perfil.** `PATCH /users/me` cambia solo los campos enviados. `phone` va con código de país (`+573001234567`); `null` borra el teléfono o la foto.

**Foto**
1. `POST /users/me/uploads` con `contentType` (`image/jpeg`, `image/png` o `image/webp`) y `sizeBytes` (máximo 2 MB).
2. Antes de 5 minutos, `PUT` del archivo a `uploadUrl`, con el mismo `Content-Type` y **sin** `Authorization` ni cookies.
3. `PATCH /users/me` con `avatarKey`. El servidor abre el archivo: si no es una imagen válida, responde `VALIDATION_ERROR` y lo borra; hay que subirlo de nuevo.

**Contraseña.** `POST /users/me/password` cierra las demás sesiones y devuelve una nueva: reemplaza el `accessToken`. Si la contraseña actual es incorrecta responde `400` con `details` en `currentPassword`; al eliminar la cuenta, en `password`. Ambas rutas permiten 5 intentos por minuto.

### Legal

| Método y ruta | Acceso | Entrada → salida |
|---|---|---|
| `GET /legal/documents/current` | 🌐 | → `LegalDocument[]`: el vigente de cada tipo |
| `GET /legal/consents` | 👤 | → `Consent[]`: el historial propio, del más reciente al más antiguo |
| `POST /legal/consents/camera` | 👤 | `{ documentId }` → `201`. Solo el documento `CAMERA` vigente. Repetirlo no hace nada |
| `DELETE /legal/consents/camera` | 👤 | → `204` |

### Aprendizaje

| Método y ruta | Acceso | Entrada → salida |
|---|---|---|
| `GET /levels` | 👤 | → `LevelSummary[]`, sin `unlocked` ni `games` hasta la etapa 7 |
| `GET /categories?level=BASIC` | 👤 | → `Category[]`. Sin `level`, todas |
| `GET /contents?level&categoryId&type&search&page&pageSize` | 👤 | → `Page<Content>`, en el orden del catálogo. Solo publicados. `search` ignora tildes y mayúsculas |
| `GET /contents/:id` | 👤 | → `Content` |
| `POST /contents/:id/practice` | 👤 | Marca como practicado → `204`. No da puntos ni cuenta para dominar la seña |
| `GET /progress/me` | 👤 | → resumen personal y últimas rondas |

### Rondas

| Método y ruta | Acceso | Entrada → salida |
|---|---|---|
| `POST /game-rounds` | 👤 | `{ gameType, levelCode }` o `{ gameType, assignmentId }` → `201 Round` |
| `POST /game-rounds/:id/answers` | 👤 | Respuesta → `AnswerResult` |
| `GET /game-rounds/:id` | 👤 | → estado, para continuar tras recargar |

```ts
interface Round {
  id: string
  gameType: GameType
  status: 'IN_PROGRESS' | 'COMPLETED'
  expiresAt: string
  timeLimitSeconds: number    // por pregunta o por pareja
  questions: Question[]       // vacío en PAIRS
  cards?: Card[]              // solo PAIRS: 14 cartas
  result: RoundResult | null
}

type Question =
  | { id: string; position: number; gameType: 'MULTIPLE_CHOICE'
      videoUrl: string; options: { id: string; label: string }[] }
  | { id: string; position: number; gameType: 'SPELLING'
      letterVideoUrls: string[] }
  | { id: string; position: number; gameType: 'PHRASE_BUILDER'
      videoUrl: string; tiles: { id: string; label: string }[] }

type Card = { id: string } & (
  | { kind: 'SIGN'; videoUrl: string }
  | { kind: 'LABEL'; label: string }
)

type AnswerRequest =
  | { questionId: string; optionId: string }     // MULTIPLE_CHOICE
  | { questionId: string; text: string }         // SPELLING
  | { questionId: string; tileIds: string[] }    // PHRASE_BUILDER, en orden
  | { cardIds: [string, string] }                // PAIRS

interface AnswerResult {
  isCorrect: boolean
  points: number | null            // null si aún hay segunda oportunidad
  correctAnswer: string | null     // solo tras fallar la segunda
  retryQuestionIds: string[]       // se llena al terminar los 7 primeros intentos
  roundCompleted: boolean
  result: RoundResult | null
}

interface RoundResult {
  score: number                    // 0 a 100
  firstTryCorrect: number
  secondTryCorrect: number
  newlyMastered: { contentId: string; label: string }[]
  unlockedLevel: LevelCode | null
  assignment: { score: number; minScore: number; status: AssignmentStatus } | null
}
```

**Cómo jugar una ronda**
1. Muestra las 7 preguntas en orden y envía cada respuesta.
2. Si falla, indica que podrá intentarlo al final. No muestres la solución.
3. Cuando `retryQuestionIds` tenga elementos, vuelve a mostrarlas.
4. Con `roundCompleted: true`, muestra `result`.

El tiempo lo mide el servidor; el reloj del navegador es solo visual. Si la persona abandona, la ronda no cuenta. El puntaje se explica en `INSTRUCTIONS.md`, sección 10.

### Clases: estudiante

| Método y ruta | Acceso | Entrada → salida |
|---|---|---|
| `POST /classroom-requests` | 👤 | `{ type: 'JOIN', classroomCode, message? }` o `{ type: 'LEAVE', classroomId, message? }` → `201 MyClassroomRequest`. Máximo 5 por minuto por persona |
| `GET /classroom-requests/me?page&pageSize` | 👤 | → `Page<MyClassroomRequest>`, primero las más nuevas |
| `DELETE /classroom-requests/:id` | 👤 | Cancela la propia → `204` |
| `GET /classrooms/me` | 👤 | → `MyClassroom[]`: activas, en colegios activos |
| `GET /classrooms/:id/assignments/me` | 🎓 | → tareas con su estado y puntaje |

**Entrar a una clase.** El código acepta minúsculas. Un código desconocido, de una clase archivada o de un colegio suspendido responde igual: `404 CLASSROOM_CODE_NOT_FOUND`. Mientras la solicitud esté pendiente, la persona ve el nombre de la clase y del colegio, pero no aparece en `GET /classrooms/me`. Si la rechazan o la cancela, puede enviar otra.

**Salir.** La persona sigue en la clase hasta que lo aprueben. Al salir de la última clase de un colegio, ese colegio desaparece de `memberships`: vuelve a pedir `GET /auth/me`.

### Clases: profesor y colegio

| Método y ruta | Acceso | Entrada → salida |
|---|---|---|
| `GET /institutions/:id/classrooms?status&search&page&pageSize` | 👩‍🏫 | → `Page<Classroom>`, primero las más nuevas. Profesor: las suyas. Colegio: todas. `search`: nombre o código |
| `POST /institutions/:id/classrooms` | profesor o 🏫 | `{ name, description? }` → `201 Classroom`. Si la crea un profesor, queda asignado |
| `GET`, `PATCH /classrooms/:id` | 👩‍🏫 | → `Classroom`. `PATCH`: `{ name?, description? }`; `null` borra la descripción |
| `POST /classrooms/:id/archive` | 👩‍🏫 | → `204`. No se puede deshacer. Cancela sus solicitudes pendientes. Con estudiantes, `409` |
| `PUT /classrooms/:id/teachers` | 🏫 | `{ membershipIds: [] }` → `Classroom`. Reemplaza la lista, que puede quedar vacía. Máximo 50, docentes de ese colegio |
| `GET /classrooms/:id/requests?status&page&pageSize` | 👩‍🏫 | → `Page<ClassroomRequestForReview>`, primero las más antiguas. Sin `status`, todas |
| `POST /classroom-requests/:id/approve` y `/reject` | 👩‍🏫 | → `ClassroomRequestForReview`. Si la cuenta está bloqueada, no se aprueba el ingreso: `409 ACCOUNT_NOT_ACTIVE` |
| `GET /classrooms/:id/students?search&page&pageSize` | 👩‍🏫 | → `Page<ClassroomStudent>`, por nombre. El resumen de progreso llega en la etapa 9 |
| `DELETE /classrooms/:id/students/:enrollmentId` | 👩‍🏫 | → `204` |
| `GET /classrooms/:id/assignments` | 👩‍🏫 | |
| `POST /classrooms/:id/assignments` | 👩‍🏫 | `{ levelCode, title, instructions?, dueAt, minScore }` |
| `PATCH /assignments/:id` | 👩‍🏫 | `{ title?, instructions?, dueAt?, minScore?, position? }` |
| `POST /assignments/:id/archive` | 👩‍🏫 | → `204` |
| `GET /assignments/:id/results` | 👩‍🏫 | → resultado por estudiante |
| `GET /classrooms/:id/progress` | 👩‍🏫 | → resumen de la clase |
| `GET /institutions/:id/students/:membershipId/progress` | 👩‍🏫 | → detalle en ese colegio |

**Acceso a una clase.** Si la persona no la enseña ni administra el colegio, la respuesta es `404 NOT_FOUND`, igual que si no existiera, aunque enseñe otra clase del mismo colegio. Un estudiante de la clase recibe `403 FORBIDDEN`. Si un profesor deja la clase o el colegio, pierde el acceso en la siguiente petición.

Quien revisa ve el nombre y el código `KIN-` de cada persona, nunca su correo, teléfono ni fecha de nacimiento.

### Colegio

| Método y ruta | Acceso | Entrada → salida |
|---|---|---|
| `GET`, `PATCH /institutions/:id` | 🏫 | → `Institution`. `PATCH`: solo `{ logoKey }`; `null` borra el logo |
| `POST /institutions/:id/uploads` | 🏫 | Logo: `{ contentType, sizeBytes }` → `{ uploadUrl, key }`. Mismos pasos y límites que la foto |
| `GET /institutions/:id/overview` | 🏫 | → totales (etapa 9) |
| `GET /institutions/:id/members?role&search&page&pageSize` | 🏫 | → `Page<Member>`, por nombre. Solo activos. `search`: nombre o código |
| `POST /institutions/:id/teachers` | 🏫 | `{ userCode }` → `201 Member`. Acepta minúsculas |
| `DELETE /institutions/:id/teachers/:membershipId` | 🏫 | → `204` |
| `GET /institutions/:id/audit-logs` | 🏫 | → `Page` (etapa 11) |

**Acceso a un colegio.** Si la persona no pertenece a él, la respuesta es `404 NOT_FOUND`, igual que si no existiera. Si pertenece pero está suspendido, `403 INSTITUTION_SUSPENDED`. Si pertenece con otro rol, `403 FORBIDDEN`.

`Member` no incluye correo, teléfono ni fecha de nacimiento (DEC-64).

### Administrador general

| Método y ruta | Entrada → salida |
|---|---|
| `GET /admin/overview` | → totales globales |
| `GET /admin/institutions?status&search&page&pageSize` | → `Page<Institution>`, primero los más nuevos. `search`: nombre, correo de contacto o código |
| `POST /admin/institutions` | `{ name, contactEmail, adminEmail, adminName }` → `201 { institution, activationUrl }` |
| `PATCH /admin/institutions/:id` | `{ name?, contactEmail? }` → `Institution` |
| `POST /admin/institutions/:id/activation-link` | `{ membershipId? }` (cuerpo opcional) → `201 { activationUrl }`. Anula los enlaces anteriores. Si la cuenta ya se activó, `409 ALREADY_ACTIVATED`. Si hay varias sin activar y no se indica cuál, `409 SEVERAL_PENDING_ADMINISTRATORS` |
| `GET /admin/institutions/:id/administrators` | → `InstitutionAdministrator[]` |
| `POST /admin/institutions/:id/administrators` | `{ adminEmail, adminName }` → `201 { administrator, activationUrl }`. Si ya tiene un rol en ese colegio, `409` |
| `DELETE /admin/institutions/:id/administrators/:membershipId` | → `204`. Si es la última persona, `409 LAST_INSTITUTION_ADMIN` |
| `PATCH /admin/institutions/:id/status` | `{ status: 'ACTIVE' \| 'SUSPENDED', reason? }` → `Institution`. `ACTIVE` también recupera un colegio eliminado, con sus miembros. Si se quedó sin quien lo administre, `409 INSTITUTION_WITHOUT_ADMIN`: agrega a alguien primero |
| `DELETE /admin/institutions/:id` | → `204`. Deja de existir para sus miembros |
| `GET /admin/users?status&role&search&page&pageSize` | → `Page<AdminUser>`, primero las más nuevas. `role`: `ADMIN`, `USER` o un rol de colegio (`MembershipRole`), que busca en cualquier colegio. `search`: nombre, correo o código |
| `PATCH /admin/users/:id/status` | `{ status: 'ACTIVE' \| 'SUSPENDED' \| 'BANNED', reason? }` → `AdminUser`. `ACTIVE` también recupera una cuenta eliminada, pero no sus membresías |
| `DELETE /admin/users/:id` | `{ reason? }` (cuerpo opcional) → `204` |
| `GET /admin/categories` | → `AdminCategory[]` |
| `POST /admin/categories` | `{ levelCode, name, description?, position? }` → `201 AdminCategory`. Sin `position`, queda de última |
| `PATCH /admin/categories/:id` | Los mismos campos, opcionales → `AdminCategory`. Su `slug` no cambia |
| `GET /admin/contents?status&level&categoryId&type&search&page&pageSize` | → `Page<AdminContent>`, en cualquier estado |
| `GET /admin/contents/:id` | → `AdminContent` |
| `POST /admin/uploads` | `{ purpose: 'VIDEO' \| 'THUMBNAIL', contentType, sizeBytes }` → `{ uploadUrl, key }`. Video: MP4, máximo 10 MB. Miniatura: JPG, PNG o WebP, máximo 2 MB |
| `POST /admin/contents` | Ver abajo → `201 AdminContent`, siempre en borrador |
| `PATCH /admin/contents/:id` | Los mismos campos, opcionales, y `position` → `AdminContent`. Cambiar el video de algo publicado lo devuelve a borrador |
| `POST /admin/contents/:id/publish` | `{ reviewerName? }` (cuerpo opcional) → `AdminContent`. También recupera uno archivado |
| `POST /admin/contents/:id/archive` | → `204`. Si está en una frase publicada, `409 CONTENT_IN_PUBLISHED_PHRASE` |
| `GET /admin/audit-logs?institutionId&action&page` | → `Page` |

`activationUrl` se muestra **una sola vez**: agrega un botón para copiarla. También se envía por correo y vence en 7 días. Es `null` si el correo ya tenía cuenta; en ese caso `adminName` no se usa y la persona entra con su contraseña de siempre.

**Pantalla para cargar un video**
1. `POST /admin/uploads` con el tipo y tamaño del archivo.
2. `PUT` del archivo a `uploadUrl`, con el mismo `Content-Type` y **sin** `Authorization`.
3. `POST /admin/contents`:

```json
{
  "categoryId": "uuid",
  "label": "Buenos días",
  "slug": "buenos-dias",
  "type": "WORD",
  "motion": "DYNAMIC",
  "supportsCamera": false,
  "videoKey": "contents/videos/…",
  "thumbnailKey": null,
  "componentIds": []
}
```

4. Revisar la seña y publicar.

`slug` es opcional: si falta, el servidor lo genera. `componentIds` solo se usa en `PHRASE`, en el orden de la LSC; una seña se puede repetir. Solo `categoryId`, `label` y `type` son obligatorios: sin `motion` queda `STATIC` y sin `supportsCamera`, `false`.

El servidor abre el video: si no es un MP4 completo con imagen, responde `VALIDATION_ERROR` en `videoKey` y lo borra; hay que subirlo de nuevo. Un archivo pertenece a un solo contenido, y al reemplazarlo se borra el anterior. La miniatura es opcional.

Después de publicar, `slug` y `type` ya no cambian, ni siquiera si vuelve a borrador.

### Cámara

`POST /recognition/evaluate` y `GET /recognition/status`. Ver `RECOGNITION_CONTRACT.md`.

El aviso de cámara es el documento `CAMERA` de `GET /legal/documents/current`. Debajo del texto van dos botones: **Acepto usar la cámara** · **Ahora no**.

Si `isSimulated` es `true`, muestra "Resultado de prueba": **no es una evaluación real**.

---

## 5. Orden sugerido

1. `httpClient` con token, refresh compartido y errores.
2. Registro, login, recuperación, activación y `Me`.
3. Selector de espacio y guards.
4. Niveles y diccionario.
5. Rondas y resultados.
6. Clases, solicitudes y tareas.
7. Paneles de colegio y administrador, incluida la carga de videos.
8. Cámara.

Los contratos en `domain/repositories` pasan a ser asíncronos: hoy varios devuelven datos directamente porque leen `localStorage`.

---

## 6. Preguntas que un agente debe hacer antes de continuar

- Si necesita un campo o endpoint que no está aquí.
- Si una pantalla del diseño contradice una regla.
- Si tendría que calcular puntaje, progreso o permisos en el navegador.
- Si tendría que guardar un token o una clave fuera de la memoria.
