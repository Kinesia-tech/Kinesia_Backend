# Kinesia API: instrucciones de construcción

Reglas para construir el backend NestJS de Kinesia, una aplicación para aprender Lengua de Señas Colombiana (LSC). Las leen las personas del equipo y los agentes de IA.

**Orden de lectura:** este archivo → `STAGES.md` → el documento de `docs/` que cite la etapa.

| Documento | Para qué sirve |
|---|---|
| `STAGES.md` | Orden de construcción y criterio de cierre de cada etapa |
| `docs/DATA_MODEL.md` | Tablas, restricciones y cambios frente al diagrama original |
| `docs/USER_STORIES.md` | Historias de usuario actualizadas |
| `docs/FRONTEND_INTEGRATION.md` | Contrato de la API para el frontend |
| `docs/RECOGNITION_CONTRACT.md` | Conexión con el servicio de cámara en Python |
| `docs/DECISIONS.md` | Decisiones tomadas y pendientes |
| `docs/LEGAL_DRAFT.md` | Borrador de términos, privacidad y aviso de cámara |

Si dos documentos se contradicen, **detente y pregunta**. No elijas uno por tu cuenta.

---

## 1. Reglas para el agente de IA

1. Trabaja una etapa a la vez, en el orden de `STAGES.md`. No adelantes código de otra etapa.
2. Antes de decidir algo que no esté escrito, revisa `docs/DECISIONS.md`. Si aparece como pendiente, o cambia el producto, la seguridad, los datos o un contrato, **pregunta al encargado del backend (Andrés)**.
3. No modifiques el código Python del repositorio (`app/`, `tests/`, `Dockerfile`, `requirements*.txt`, `pyproject.toml`, `.github/workflows/ci.yml` y `cd.yml`). Es de Héctor.
4. No leas ni muestres valores de archivos `.env`. Usa solo `.env.example`.
5. No inventes resultados. Si una prueba no se ejecutó, dilo.
6. Al cambiar una regla, edita solo la sección afectada. Nunca reemplaces un documento completo.
7. Al terminar cada etapa, entrega el reporte de la sección 14.

---

## 2. Qué se construye

Una persona crea **una sola cuenta** y siempre conserva su espacio personal de aprendizaje. Además puede pertenecer a uno o varios colegios, con un rol distinto en cada uno.

### Vocabulario obligatorio

| Término en la interfaz | Nombre en el código | Significado |
|---|---|---|
| Curso o nivel | `Level` | Ruta de contenido: básico, intermedio, avanzado |
| Módulo o tema | `Category` | Grupo dentro de un nivel: abecedario, saludos, familia |
| Clase o aula | `Classroom` | Salón de un colegio, con código, profesores y estudiantes |
| Contenido o seña | `Content` | Letra, número, palabra o frase con su video |
| Tarea | `Assignment` | Nivel que un profesor asigna a una clase, con fecha y puntaje mínimo |
| Ronda | `GameRound` | Partida de 7 preguntas |

**No uses `Course` en el código.** El frontend lo usaba para dos cosas distintas (DEC-02).

### Los 5 tipos de usuario

| Tipo | Cómo se representa |
|---|---|
| Administrador general | `users.platform_role = ADMIN` |
| Colegio | Membresía con rol `INSTITUTION_ADMIN` |
| Profesor | Membresía con rol `TEACHER` |
| Estudiante de colegio | Membresía con rol `STUDENT` |
| Estudiante independiente | Usuario sin membresías activas |

### Fuera del MVP

XP, rachas, vidas, medallas, ranking, notificaciones en la app, correos al aprobar o rechazar solicitudes de clase (DEC-74), chat, verificación de correo, pagos y edición del contenido por profesores. No los construyas ni dejes tablas vacías para ellos.

---

## 3. Stack

| Pieza | Elección |
|---|---|
| Runtime | Node.js 22 |
| Framework | NestJS 12, proyecto **ESM** |
| Lenguaje | TypeScript en modo `strict` |
| Base de datos | PostgreSQL 16: Docker Compose en local, Neon en producción |
| ORM | TypeORM, `synchronize: false` siempre |
| Validación | `class-validator` y `class-transformer` |
| Documentación | `@nestjs/swagger` en `/api/docs` |
| Pruebas | Vitest y Supertest |
| Contraseñas | `argon2`; si falla al empaquetar para Amplify, `bcryptjs` |
| Archivos | Backblaze B2 con la API S3 (`@aws-sdk/client-s3`), bucket privado |
| Correo | Puerto propio con adaptadores `console`, `smtp` y `resend` |
| Publicación | NestJS en Amplify Hosting; Python en Render |

Notas técnicas:

- Confirma la versión estable de cada paquete al instalarlo y revisa la guía oficial de NestJS 12. No uses versiones `next` ni `beta`.
- Vitest necesita soporte de metadatos de decoradores para la inyección de dependencias. Comprueba en la etapa 0 que un servicio inyectado funciona dentro de una prueba.
- En entidades con relaciones circulares usa el tipo `Relation<T>` de TypeORM; en ESM evita errores de inicialización.

---

## 4. Repositorio

Un solo repositorio (`Kinesia_Backend`) con **dos aplicaciones aisladas**. No comparten código, dependencias ni proceso: se comunican por HTTP.

```text
Kinesia_Backend/
├── api/                  # NestJS: núcleo del backend
├── app/  tests/  ...     # Python/FastAPI: solo reconocimiento (Héctor)
└── .github/workflows/
    ├── ci.yml, cd.yml    # de Python, no tocar
    └── api-ci.yml        # nuevo, solo para api/
```

Por ahora Python se queda en la raíz para no bloquear a Héctor. Moverlo a `recognition/` es el pendiente PEN-04.

### Estructura de `api/`

```text
api/
├── CLAUDE.md  INSTRUCTIONS.md  STAGES.md  docs/
├── docker-compose.yml  .env.example
├── src/
│   ├── main.ts  app.module.ts
│   ├── config/           # validación de variables de entorno
│   ├── database/         # data-source, migrations/, seeds/
│   ├── shared/           # errores, paginación, guards, storage, email
│   └── modules/
│       ├── auth/         ├── users/        ├── legal/
│       ├── institutions/ ├── classrooms/   ├── assignments/
│       ├── content/      ├── games/        ├── progress/
│       ├── recognition/  ├── audit/        └── health/
└── test/                 # pruebas e2e
```

### Clean Architecture por módulo

```text
modules/<name>/
├── domain/          # entidades, reglas puras, puertos (interfaces)
├── application/     # casos de uso
├── infrastructure/  # entidades TypeORM, repositorios, adaptadores
└── presentation/    # controladores y DTO
```

- `domain` no importa NestJS, TypeORM ni otra capa.
- `application` depende solo de `domain`. Recibe los puertos por inyección.
- `infrastructure` implementa los puertos. Las entidades TypeORM viven aquí y se convierten con mappers.
- `presentation` valida la entrada, llama a un caso de uso y da forma a la respuesta. No contiene reglas de negocio.
- Un módulo usa a otro mediante sus casos de uso o puertos exportados, nunca su repositorio.
- Verifica estas fronteras con una regla del linter o una prueba de arquitectura.

---

## 5. Convenciones

- **Todo el código en inglés:** archivos, clases, variables, tablas, columnas, comentarios, commits y PR.
- Los mensajes de error para usuarios van en español; su `code` va en inglés.
- Archivos en `kebab-case`, clases en `PascalCase`, columnas en `snake_case`, JSON en `camelCase`.
- Fechas en UTC (`timestamptz`), en formato ISO 8601. `birthDate` es una fecha sin hora.
- IDs en UUID.
- Sin `any`. Sin código comentado. Los comentarios explican el motivo, no lo que hace cada línea.

### Formato de la API

- Prefijo `/api/v1`. Salud en `GET /api/v1/health`.
- Éxito: el recurso directo, sin envoltorio.
- Listas: `{ "items": [], "page": 1, "pageSize": 20, "total": 0 }`. `pageSize` máximo: 100.
- Errores, siempre con esta forma:

```json
{
  "statusCode": 403,
  "code": "LEVEL_LOCKED",
  "message": "Este nivel aún está bloqueado.",
  "details": null,
  "path": "/api/v1/game-rounds",
  "timestamp": "2026-12-23T15:00:00.000Z"
}
```

| Código | Cuándo |
|---|---|
| 400 | Datos inválidos |
| 401 | Token ausente, inválido o vencido, o credenciales incorrectas |
| 403 | Sin permiso, cuenta o colegio bloqueado, nivel bloqueado, falta un consentimiento |
| 404 | No existe, o pertenece a otro colegio y no se debe revelar |
| 409 | Conflicto: duplicado o estado que no lo permite |
| 429 | Demasiados intentos |
| 503 | El reconocimiento no está disponible |

---

## 6. Cuentas y sesión

### Registro

- Público y **solo crea estudiantes**. Nadie se registra como profesor, colegio o administrador.
- Campos: nombre, apellido, correo, contraseña (mínimo 8), fecha de nacimiento, aceptación de términos y, si es menor de 18, la declaración del representante legal.
- La edad se calcula en el servidor. Sin la declaración, un menor recibe `400 GUARDIAN_DECLARATION_REQUIRED`.
- El usuario y su consentimiento se guardan en la misma transacción.
- Se genera un código `KIN-XXXXXX`.

### Códigos

| Prefijo | Para | Uso |
|---|---|---|
| `KIN-` | Persona | El colegio lo usa para nombrarla profesora |
| `INS-` | Colegio | Solo identificación |
| `CLS-` | Clase | El estudiante lo usa para pedir ingreso |

Seis caracteres al azar sin `0`, `O`, `1`, `I`. Se generan con `crypto` y se reintenta si hay colisión.

### Tokens

- **Access token:** JWT de 15 minutos. Contiene solo `sub` (ID de usuario) y `platformRole`. El frontend lo guarda en memoria.
- **Refresh token:** valor aleatorio, no JWT, válido 7 días. Viaja en la cookie httpOnly `kinesia_rt` y en la base se guarda su hash SHA-256.
- Cada uso rota el refresh y extiende los 7 días. Si se reutiliza uno ya rotado, se revoca toda la familia. Hay 10 segundos de tolerancia para dos pestañas simultáneas.
- Cambiar o recuperar la contraseña revoca todas las sesiones.
- **Las membresías no van en el JWT.** Se consultan en cada petición, así una suspensión tiene efecto inmediato.

### Cookie sin dominio propio

Safari puede bloquear cookies entre sitios distintos. El frontend debe usar una regla de Amplify que redirija `/api/<*>` al backend, para que el navegador vea un solo sitio. Configura la cookie con variables:

- Con la regla: `COOKIE_SAME_SITE=lax`.
- Sin la regla (respaldo): `COOKIE_SAME_SITE=none` y `Secure`.

En ambos casos `path` es `/api/v1/auth`.

### Contraseña olvidada y activación

- Ambos casos usan un **enlace de un solo uso** (tabla `password_tokens`). No existen contraseñas temporales.
- Recuperación: vence en 1 hora. La respuesta es siempre `202`, exista o no el correo.
- Activación del colegio: vence en 7 días. Al crear el colegio, la respuesta incluye `activationUrl` **una sola vez**, para que el administrador la entregue en la visita aunque el correo falle.
- El token se guarda como hash. Usarlo invalida los demás del mismo usuario.

### Estados

| Estado | Efecto |
|---|---|
| `ACTIVE` | Normal |
| `SUSPENDED` | Bloqueo reversible: `403 ACCOUNT_SUSPENDED` |
| `BANNED` | Bloqueo por falta grave: `403 ACCOUNT_BANNED` |
| `DELETED` | Eliminación lógica: no puede entrar |

El guard consulta el estado en cada petición. En el login, el estado solo se revela si la contraseña es correcta.

### Eliminar una cuenta

- Es eliminación lógica: cambia el estado, llena `deleted_at`, revoca sesiones y termina membresías. Los datos permanecen por auditoría.
- Las clases de un profesor eliminado siguen existiendo, sin él.
- El último administrador general o el último administrador de un colegio no puede eliminarse: `409`.
- El correo queda ocupado. Un administrador puede reactivar la cuenta.

---

## 7. Permisos

Dos niveles: `platform_role` para el administrador general y **membresía** para todo lo de un colegio. El ID del colegio o de la clase viene en la URL y el servidor comprueba la membresía. Nunca confíes en un rol enviado por el cliente.

| Acción | Admin | Colegio | Profesor | Estudiante |
|---|---|---|---|---|
| Crear, suspender o eliminar colegios | ✔ | – | – | – |
| Suspender, banear o eliminar cuentas | ✔ | – | – | Solo la propia |
| Cargar y publicar videos | ✔ | – | – | – |
| Agregar o retirar a quien administra un colegio | ✔ | – | – | – |
| Nombrar o retirar profesores | ✔ | ✔ | – | – |
| Crear y editar clases | ✔ | ✔ | Las suyas | – |
| Asignar o cambiar el profesor de una clase | ✔ | ✔ | – | – |
| Aprobar ingresos y salidas | ✔ | ✔ | Sus clases | – |
| Retirar a un estudiante | ✔ | ✔ | Sus clases | – |
| Crear tareas | ✔ | ✔ | Sus clases | – |
| Ver progreso | ✔ | Su colegio | Sus estudiantes, en ese colegio | El propio |
| Jugar y ver el diccionario | ✔ | ✔ | ✔ | ✔ |

- "Colegio" es siempre **su propio** colegio.
- El administrador general pasa las comprobaciones de membresía, y cada acción suya queda en auditoría.
- Suspender un colegio bloquea todas sus rutas (`403 INSTITUTION_SUSPENDED`) para sus administradores, profesores y estudiantes. El espacio personal y los demás colegios siguen funcionando.

---

## 8. Colegios y clases

### Quien administra el colegio

- Puede haber varias personas. Solo el administrador general las agrega, por correo, o las retira (DEC-68).
- Un colegio que no esté eliminado nunca queda sin quien lo administre: `409`.

### Profesores

- El colegio o el administrador nombra profesor a una persona con su código `KIN-`. Es inmediato y se le avisa por correo.
- Hay una sola membresía por persona y colegio. Al volver se reactiva la misma, y el historial de entradas y salidas queda en auditoría (DEC-61).
- Una persona tiene un solo rol por colegio, pero puede tener roles distintos en colegios distintos.
- Para nombrar profesor a quien es estudiante en ese colegio, primero deben terminar sus clases como estudiante: `409`.
- Retirar a un profesor no borra sus clases. Una clase puede quedar sin profesor o tener varios.
- Si un profesor crea una clase, queda asignado a ella. Si la crea el colegio, puede quedar sin profesor.

### Ingreso y salida de estudiantes

1. El estudiante escribe el código `CLS-` y crea una solicitud `JOIN`.
2. Un profesor de la clase o el colegio la aprueba o rechaza.
3. Al aprobar, en una transacción: se crea la membresía `STUDENT` si no existe y se crea o reactiva la inscripción.
4. Para salir crea una solicitud `LEAVE`, que también requiere aprobación.

Reglas:

- Solo puede haber una solicitud pendiente por persona, clase y tipo.
- El estudiante puede cancelar una solicitud pendiente. Tras una rechazada o cancelada puede enviar otra.
- Quien enseña o administra en un colegio no puede ser estudiante de sus clases: `409`.
- No se aprueba el ingreso de una cuenta suspendida, baneada o eliminada: `409`.
- Al retirar a un estudiante se cancela su solicitud de salida.
- Quien revisa ve nombre y código `KIN-`, no correo, teléfono ni fecha de nacimiento.
- Todo estudiante de un colegio está en al menos una clase. Al salir de la última, su membresía termina.
- Para cambiar de clase: primero entra a la nueva, luego sale de la anterior.
- Al volver a una clase anterior, continúa el progreso que tenía en ella.
- Un profesor **no** agrega estudiantes por código. Comparte el código de la clase (DEC-12).
- Una clase con estudiantes activos no se puede archivar: `409`. Al archivarla se cancelan sus solicitudes pendientes, y no se puede deshacer (DEC-73).

---

## 9. Contenido y videos

- Jerarquía: `Level` → `Category` → `Content`. El nivel de un contenido sale de su categoría.
- Tipos: `LETTER`, `NUMBER`, `WORD`, `PHRASE`. Movimiento: `STATIC` o `DYNAMIC`.
- Una `PHRASE` guarda sus señas en orden en `content_components`. **El orden es el de la LSC**, que puede diferir del español.
- Los totales se calculan contando contenidos publicados. Nunca escribas "100" en el código.

### Slugs

Formato: `^[a-z0-9]+(-[a-z0-9]+)*$`. Son únicos y no cambian después de publicar.

| Contenido | Slug |
|---|---|
| Letra A | `letra-a` |
| Letra Ñ | `letra-enie` |
| Número 5 | `numero-5` |
| Buenos días | `buenos-dias` |
| Niño | `ninio` |

En palabras y frases, `ñ` se convierte en `ni`. Así no choca con la `n`, que es el problema actual del servicio Python.

### Estados

`DRAFT` → `PUBLISHED` → `ARCHIVED`. Solo lo publicado aparece en el diccionario, los juegos y los totales. Para publicar se necesita un video; una frase necesita además al menos 2 componentes publicados.

Los videos se generan con IA y pueden mostrar señas incorrectas. Al publicar se puede registrar en `reviewerName` quién validó la seña.

- Desde la primera publicación, el slug y el tipo no cambian (DEC-75).
- Cambiar el video de algo publicado lo devuelve a borrador, para revisarlo otra vez.
- Una seña que forma parte de una frase publicada no se archiva ni vuelve a borrador: `409`, indicando las frases (DEC-76).
- **No adivines qué señas tienen movimiento.** Por defecto son `STATIC` y sin cámara, hasta que las revise alguien que domine LSC (PEN-15).

### Carga de videos (solo administrador general)

1. `POST /admin/uploads` devuelve una URL firmada de subida y una `key`.
2. El navegador sube el archivo directamente a Backblaze con `PUT`.
3. `POST /admin/contents` o `PATCH` recibe la `key`. El servidor comprueba que exista, su tipo, su tamaño y que sea realmente un MP4 (DEC-77).

- Video: `video/mp4`, máximo 10 MB; se recomienda menos de 1,5 MB. Miniatura y foto: JPG, PNG o WebP, máximo 2 MB.
- Se guarda solo la `key`, nunca una URL. La lectura usa URL firmadas nuevas en cada respuesta: 60 minutos para videos, 15 para imágenes.
- Valida que la `key` tenga el prefijo que el backend asignó. Un archivo que no cumple se elimina del bucket.
- `npm run content:import` carga una carpeta de videos con un CSV, siempre en borrador (DEC-79). Pasos en `README.md`. **No lo ejecutes contra el bucket real sin permiso del encargado.**
- `npm run content:check` revisa que existan los archivos de lo publicado.
- Usa un bucket propio de Kinesia, no el de otro proyecto.
- El CORS del bucket debe permitir `PUT`, `GET` y `HEAD` desde el frontend. La opción simple de la consola de Backblaze no habilita `PUT`; se configura por API.

---

## 10. Juegos y puntuación

### Juegos

| `gameType` | Nombre | Contenido que usa |
|---|---|---|
| `PAIRS` | Parejas | Cualquiera |
| `MULTIPLE_CHOICE` | Elige la correcta | Cualquiera |
| `SPELLING` | Deletreo receptivo | `WORD` de 3 a 12 letras, cuyas letras estén publicadas |
| `PHRASE_BUILDER` | Armar frases | `PHRASE` |

"Imita el modelo" usa la cámara y **no es una ronda** (sección 12).

- Un juego está disponible en un nivel si hay al menos 7 contenidos aptos publicados. Si no, `409 NOT_ENOUGH_CONTENT`. Hoy solo existe el abecedario, así que `SPELLING` no estará disponible hasta que se carguen palabras.
- La ronda elige contenidos al azar y da prioridad a los no dominados: al menos 5 de 7 cuando existan.
- `MULTIPLE_CHOICE`: 1 correcta y 3 distractores distintos del mismo nivel.
- `SPELLING`: ignora mayúsculas, tildes y espacios sobrantes, pero **distingue la Ñ de la N**.
- `PHRASE_BUILDER`: fichas de la frase más 2 distractores, desordenadas.

### Flujo

1. `POST /game-rounds` crea la ronda y devuelve 7 preguntas **sin la respuesta correcta**.
2. El cliente envía cada respuesta y **el servidor decide** si es correcta.
3. Una respuesta incorrecta no revela la solución.
4. Cuando las 7 tienen un primer intento, las falladas se pueden responder **una vez más**.
5. Al terminar la última, el servidor cierra la ronda y guarda puntaje y progreso en una transacción.

Una ronda sin terminar vence a los 60 minutos. No cuenta para nada y se borra cuando la persona inicia otra. Una pregunta respondida no se puede responder de nuevo: `409`.

### Puntos por pregunta (0 a 100)

| Resultado | Puntos |
|---|---|
| Correcta al primer intento | 70 + bono de rapidez (0 a 30) |
| Correcta en la segunda oportunidad | 40 |
| Incorrecta | 0 |

**Bono de rapidez.** El servidor mide el tiempo desde la respuesta anterior (en Parejas, desde la última pareja encontrada), o desde el inicio de la ronda:

- Hasta 3 s: 30 puntos.
- Desde el tiempo límite: 0 puntos.
- Entre ambos: `round(30 × (límite − t) / (límite − 3))`.

Límites: `MULTIPLE_CHOICE` 20 s, `SPELLING` 40 s, `PHRASE_BUILDER` 40 s, `PAIRS` 30 s por pareja.

Ejemplo: respuesta correcta en 8 s en `MULTIPLE_CHOICE`: `30 × 12 / 17 = 21`, total **91**.

**Puntaje de la ronda:** promedio de las 7 preguntas, redondeado a entero.

Ejemplo: 91, 100, 85, 40, 70, 0 y 95 suman 481; entre 7 da **69**.

### Regla especial de Parejas

En un juego de memoria es normal fallar mientras se descubren cartas, así que no hay segunda oportunidad. Son 7 parejas (14 cartas):

- Pareja encontrada con 2 fallos o menos que involucren sus cartas: 70 + bono.
- Con más de 2 fallos: 40.

Pon estos valores en un único archivo de constantes del dominio, con pruebas.

---

## 11. Progreso, niveles y tareas

### Seña dominada

- Cada pregunta suma 1 intento a esa seña. Suma 1 acierto **solo si se acertó al primer intento**; en Parejas, con 2 fallos o menos.
- Está dominada con **3 aciertos o más y 80 % de acierto o más**.
- Una vez dominada, no se pierde (`mastered_at`).

### Dos progresos separados

| Progreso | Se alimenta de | Lo ven |
|---|---|---|
| Personal (`user_content_progress`) | Todas las rondas, personales y de clase | Solo la persona y el administrador general |
| De clase (`enrollment_content_progress`) | Solo rondas de tareas de esa clase | La persona, sus profesores en ese colegio y el colegio |

El progreso de cada clase nueva empieza en cero. Una ronda de tarea actualiza ambos; una personal, solo el personal.

**Nunca expongas a un profesor o colegio la práctica personal, el progreso en otros colegios ni datos como teléfono o fecha de nacimiento.**

### Desbloqueo de niveles

- Todos empiezan en básico. El siguiente se abre con **80 % de las señas publicadas del nivel dominadas** en el progreso personal.
- El desbloqueo se guarda y no se revierte aunque después se agreguen señas.
- Un nivel sin contenido publicado no permite desbloquear el siguiente.
- El bloqueo aplica a las **rondas personales**. El diccionario siempre está abierto, y una tarea permite jugar su nivel aunque esté bloqueado en la ruta personal.
- El porcentaje del nivel muestra señas dominadas; las practicadas se muestran aparte.

### Tareas

- Una tarea asigna un **nivel existente** a una clase, con título, instrucciones, fecha límite y puntaje mínimo (0 a 100, por defecto 70).
- Al crearla se guarda en `required_games` qué juegos tiene disponibles ese nivel. Si no hay ninguno: `409`.
- **Puntaje de la tarea:** promedio de la mejor ronda en cada juego requerido. Un juego sin jugar vale 0. Se aprueba al alcanzar el mínimo.

Ejemplo: requiere 3 juegos con mejores rondas 90, 80 y 70 → 80. Con mínimo 75, aprobada.

- Las tareas tienen orden. La siguiente se abre al aprobar la anterior: `403 ASSIGNMENT_LOCKED`.
- Se puede entregar tarde; queda marcada. Una tarea aprobada no deja de estarlo.
- Al bajar el puntaje mínimo se recalculan las no aprobadas. El nivel no se puede cambiar si ya hay rondas.

| Estado para el estudiante | Condición |
|---|---|
| `LOCKED` | Falta aprobar una anterior |
| `PENDING` | Abierta, sin rondas |
| `IN_PROGRESS` | Con rondas, sin aprobar, a tiempo |
| `OVERDUE` | Venció sin aprobar; aún puede jugar |
| `PASSED` | Aprobada a tiempo |
| `PASSED_LATE` | Aprobada después de la fecha |

---

## 12. Cámara: "Imita el modelo"

Es una **práctica extra y opcional** de cada nivel, separada de las rondas.

- No da puntos, no cuenta para dominar señas, desbloquear niveles ni aprobar tareas. Nadie queda en desventaja por no tener cámara o no aceptar su uso.
- Solo aplica a contenidos con `supports_camera = true`.
- Requiere un consentimiento propio y revocable: sin él, `403 CAMERA_CONSENT_REQUIRED`.
- El navegador envía a NestJS **solo coordenadas**. Nunca imágenes ni video. NestJS no guarda ni registra las coordenadas; solo el resultado.
- El navegador **nunca** llama a Python. La clave interna vive solo en NestJS y en Python.
- Mientras el modelo sea simulado, cada respuesta lleva `isSimulated: true`.

Detalles en `docs/RECOGNITION_CONTRACT.md`.

---

## 13. Seguridad, correo y auditoría

- `helmet`, CORS con orígenes exactos y `ValidationPipe` con `whitelist`, `forbidNonWhitelisted` y `transform`.
- Límite de intentos: login y recuperación 5 por minuto por IP; solicitudes de clase 5 por minuto por usuario (DEC-72); reconocimiento 30 por minuto por usuario; general 100 por minuto. El contador en memoria no se comparte entre instancias; es aceptable en este MVP.
- Los logs no incluyen contraseñas, tokens, cookies, coordenadas, correos completos ni enlaces con token. Excepción: el adaptador de correo `console`, prohibido en producción.
- La aplicación no arranca en producción con secretos de ejemplo ni con `EMAIL_PROVIDER=console`.
- Cada consulta de un colegio filtra por `institution_id`. Las pruebas de aislamiento entre colegios son obligatorias.

**Correo.** El proyecto no tiene dominio, y Resend sin dominio verificado solo envía al correo de la propia cuenta. Por eso el código usa el puerto `EmailSender`, y `EMAIL_PROVIDER` elige:

- `console`: desarrollo. Escribe el enlace en la terminal.
- `smtp`: opción sin costo para la demo, con una cuenta de Gmail del equipo y contraseña de aplicación.
- `resend`: para cuando exista un dominio.

Si el envío falla, la operación principal **no** se deshace: se registra el error y el administrador puede reenviar.

**Auditoría.** `audit_logs` registra quién, qué, cuándo y en qué colegio, para: cambios de estado de cuentas y colegios, nombramiento y retiro de profesores, decisiones sobre solicitudes, clases, tareas, publicación de contenido y consentimientos. No guarda contraseñas ni tokens. No se edita ni se borra desde la API.

---

## 14. Pruebas, Git y cierre de etapa

### Pruebas

- **Unitarias:** puntuación, dominio de señas, desbloqueo, estado de tareas, slugs, códigos y edad.
- **Integración:** repositorios y transacciones contra PostgreSQL real, no SQLite.
- **E2E:** flujo principal y casos de error de cada módulo, permisos por rol y aislamiento entre colegios.
- Cobertura mínima: 90 % en `domain` y `application`.
- Las reglas de tiempo usan un puerto `Clock` para poder controlarlas.

### Migraciones

- Cada etapa crea sus propias tablas (DEC-60).
- **Nunca se edita ni se borra una migración ya fusionada en `develop`.** Otras bases ya la ejecutaron y no volverían a hacerlo. Una corrección va en una migración nueva.

### Git

- Una rama por etapa: `feature/stage-05-classrooms`.
- Nunca se hacen commits directos en `develop` ni en `main`.
- Correcciones fuera de una etapa: `fix/<descripcion-corta>`.
- Cambios solo de documentos: `docs/<descripcion-corta>`.
- Nombres de ramas en inglés y `kebab-case`.
- Las ramas se borran solo después de fusionar su PR, y nunca si otro PR abierto todavía depende de ellas sin haberlo redirigido.
- Conventional Commits en inglés, pequeños, y cada uno debe compilar: `feat(classrooms): add join request approval`.
- PR hacia `develop`, en inglés, con resumen, historias cubiertas y pasos de prueba. **Los aprueba otra persona; el agente no los fusiona.**
- Se continúa sin esperar la revisión, con PR encadenados:
  1. La rama nueva sale de la rama de la etapa anterior.
  2. Si la anterior no se ha fusionado, el PR apunta a ella e indica `Depends on #N`.
  3. Se fusionan en orden y con *merge commit*, no *squash*.
  4. Al fusionar y borrar la rama base, el PR siguiente debe quedar apuntando a `develop`. Compruébalo.
- Los cambios pedidos en revisión se hacen en su rama y se llevan a las siguientes con `merge`.
- `main` recibe un único PR desde `develop` al final. No se borra `develop`.

### Definición de terminado

- [ ] Cumple los criterios de sus historias
- [ ] Lint, tipos, pruebas y build en verde
- [ ] Migraciones probadas: ejecutar, revertir y ejecutar otra vez
- [ ] Swagger y `docs/FRONTEND_INTEGRATION.md` coinciden con el código
- [ ] Decisiones y pendientes nuevos anotados en `docs/DECISIONS.md`
- [ ] Tabla "Estado de las etapas" de `STAGES.md` actualizada
- [ ] PR abierto

### Reporte de etapa

1. Qué se construyó y qué historias cubre.
2. Comandos ejecutados y su resultado real.
3. Decisiones tomadas que no estaban escritas.
4. Pendientes y dudas para el encargado.
5. Enlace del PR y de cuál depende.
6. **Cambios a lo ya acordado:** qué se modificó o eliminó de etapas anteriores (código, contrato, datos o documentos) y por qué. Si no hubo, se dice.

---

## 15. Variables de entorno

| Variable | Ejemplo o nota |
|---|---|
| `NODE_ENV`, `PORT` | Local 3000; Amplify exige 3000 |
| `DATABASE_URL` | En Neon, la conexión *pooled* |
| `DATABASE_MIGRATION_URL` | En Neon, la conexión directa |
| `DATABASE_SSL` | `true` en Neon |
| `JWT_ACCESS_SECRET` | Aleatorio, distinto por entorno |
| `FRONTEND_URL`, `CORS_ORIGINS` | Sin `/` final |
| `COOKIE_SAME_SITE`, `COOKIE_SECURE` | Sección 6 |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Solo para el seed del administrador |
| `STORAGE_ENDPOINT`, `STORAGE_REGION`, `STORAGE_BUCKET_NAME`, `STORAGE_ACCESS_KEY_ID`, `STORAGE_SECRET_ACCESS_KEY` | Backblaze B2 |
| `STORAGE_CORS_ACCESS_KEY_ID`, `STORAGE_CORS_SECRET_ACCESS_KEY` | Llave temporal, solo en la terminal para `npm run storage:cors`. Nunca en `.env` (DEC-57) |
| `EMAIL_PROVIDER`, `EMAIL_FROM` | `console`, `smtp` o `resend` |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD` | Si se usa `smtp` |
| `RESEND_API_KEY` | Si se usa `resend` |
| `RECOGNITION_MODE` | `mock`, `http-stub` o `http` |
| `RECOGNITION_BASE_URL`, `INTERNAL_API_KEY` | La misma clave en Python |
| `RECOGNITION_TIMEOUT_MS` | 3000 |
| `SWAGGER_ENABLED` | `true` o `false` |

---

## 16. Publicación

- **NestJS:** Amplify Hosting con su especificación de despliegue: carpeta `.amplify-hosting/compute/default`, un `deploy-manifest.json` y un servidor Node en el puerto 3000. El paquete sin comprimir no puede pasar de 220 MB, así que solo incluye dependencias de producción.
- **Python:** Render, con su `Dockerfile` actual. Queda accesible desde internet y protegido por la clave interna; no hay red privada entre ambos servicios.
- **Base de datos:** Neon. Las migraciones se ejecutan **desde una terminal o CI, no al arrancar**, para evitar que dos instancias migren a la vez.
- El servidor no guarda archivos en disco ni depende de tareas programadas.
- La cuenta de AWS aún no existe (PEN-02). La etapa 12 deja todo preparado y probado en local; publicar requiere al encargado.
