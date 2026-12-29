# Decisiones y pendientes

Registro común del equipo. **Antes de cambiar algo de esta lista, habla con el encargado.** Los agentes de IA deben preguntar antes de contradecir una decisión o resolver un pendiente.

**Origen:** 👤 la definió el encargado del backend · 💡 propuesta aceptada · 🔧 decisión técnica tomada al redactar, abierta a revisión

---

## 1. Decisiones

### Producto

| ID | Decisión | Por qué | Origen |
|---|---|---|---|
| DEC-01 | Una persona tiene una sola cuenta y un espacio personal permanente. El rol se da por colegio | Puede aprender sola, estar en varios colegios y ser profesora en uno y estudiante en otro. Suspender un colegio no afecta lo demás | 👤 |
| DEC-02 | "Curso" es un nivel de contenido (`Level`) y "clase" es un salón (`Classroom`) | El frontend usaba "curso" para ambas cosas | 👤 |
| DEC-03 | El registro público solo crea estudiantes. El colegio o el administrador nombra profesores | Un profesor ve datos de menores; no puede nombrarse solo | 👤 |
| DEC-04 | Solo el administrador general crea colegios | El vínculo se hace por visita o correo, fuera de la aplicación | 👤 |
| DEC-05 | Entrar y salir de una clase requiere aprobación | El colegio debe controlar quién está en sus clases | 👤 |
| DEC-06 | Colegio y profesor crean clases y aprueban estudiantes. Solo el colegio cambia profesores | El colegio administra; el profesor opera sus clases | 👤 |
| DEC-07 | La tarea asigna un nivel existente, con fecha límite y puntaje mínimo. Al aprobar se abre la siguiente | Más simple que elegir señas una por una | 👤 |
| DEC-08 | El progreso personal suma todo. El de clase empieza en cero | El profesor necesita ver trabajo nuevo; la persona no debe perder lo aprendido | 💡 |
| DEC-09 | Profesor y colegio no ven la práctica personal | Es información privada, muchas veces de menores | 💡 |
| DEC-10 | Se empieza en básico y el siguiente nivel se abre con 80 % dominado | Progresión tipo Duolingo | 💡 |
| DEC-11 | XP, rachas, vidas, medallas y ranking quedan fuera del MVP | Prioridad al aprendizaje y a los colegios | 💡 |
| DEC-12 | El profesor no agrega estudiantes por código; ellos solicitan entrar | Evita vincular a alguien sin que lo pida. Cambia la HU-07 | 🔧 |
| DEC-13 | El diccionario siempre está abierto; se bloquean las rondas | La HU-10 pide estudiar sin bloqueos y la ruta pide desbloqueo. Así se cumplen ambas | 🔧 |
| DEC-14 | La cámara es práctica extra: no da puntos, no desbloquea ni cuenta en tareas | El modelo aún es simulado y no todos tienen cámara o aceptan usarla | 🔧 |
| DEC-15 | "Armar frases" (HU-19) es un juego más, para el nivel avanzado | Las frases no sirven en Deletreo, y la HU-19 ya lo pedía | 🔧 |

### Puntuación

| ID | Decisión | Por qué | Origen |
|---|---|---|---|
| DEC-16 | El servidor decide si una respuesta es correcta y mide el tiempo | El puntaje no se puede alterar desde el navegador | 💡 |
| DEC-17 | 7 preguntas; 70 + hasta 30 por rapidez, 40 en segunda oportunidad, 0 si falla; promedio de 0 a 100 | Premia saber la seña más que la velocidad y permite corregir | 💡 |
| DEC-18 | Seña dominada: 3 aciertos o más y 80 % o más. Solo cuentan los del primer intento, y no se pierde | Un acierto tras fallar puede ser descarte, no conocimiento | 💡 la regla, 🔧 el detalle |
| DEC-19 | Parejas tolera 2 fallos por pareja y no tiene segunda oportunidad | En memoria es normal fallar al descubrir cartas | 🔧 |
| DEC-20 | Puntaje de la tarea: promedio de la mejor ronda en cada juego disponible | Obliga a practicar todos los juegos y permite reintentar | 🔧 |
| DEC-21 | Los totales se calculan desde la base | La cantidad de señas cambiará | 👤 |
| DEC-38 | Deletreo no ofrece la pista "ver primera letra" | Alteraría el puntaje. Cambia la HU-14 | 🔧 |

### Cuentas, datos y privacidad

| ID | Decisión | Por qué | Origen |
|---|---|---|---|
| DEC-22 | Access token JWT de 15 minutos y refresh rotativo de 7 días en cookie httpOnly | Sesión cómoda, con poco riesgo si se roba un token | 💡 |
| DEC-23 | Recuperar contraseña y activar un colegio usan un enlace de un solo uso. **Reemplaza** la contraseña temporal | Una clave temporal viaja en texto y permite que otra persona cambie tu contraseña. Es un solo mecanismo para ambos casos | 👤 |
| DEC-24 | El administrador recibe el enlace de activación en pantalla | Funciona aunque el correo no salga | 🔧 |
| DEC-25 | Menores: una casilla donde se declara la autorización del representante legal, dentro de unos términos únicos | Es lo proporcional para un MVP académico. Ver riesgo R-01 | 👤 |
| DEC-26 | La cámara tiene un consentimiento aparte y revocable | Es un uso distinto y más delicado que tener una cuenta | 💡 |
| DEC-27 | Eliminar una cuenta la inactiva y conserva los datos | Auditoría y control. Ver riesgo R-02 | 👤 |
| DEC-28 | Código único `KIN-` para toda persona, `INS-` para colegios, `CLS-` para clases. **Reemplaza** `PRO-` y `EST-` | El rol cambia; el código de la persona no debería cambiar con él | 🔧 |
| DEC-29 | Contenido con estado borrador y publicado | Los videos hechos con IA deben revisarse antes de enseñarse | 🔧 |

### Técnicas

| ID | Decisión | Por qué | Origen |
|---|---|---|---|
| DEC-30 | NestJS en `api/`, en el mismo repositorio que Python | Un solo backend para el equipo, con dos aplicaciones aisladas | 💡 |
| DEC-31 | NestJS en Amplify, Python en Render, base en Neon, videos en Backblaze. **Reemplaza** EC2, Caddy, RDS, S3, CloudFront y App Runner | Sin presupuesto. Amplify no ejecuta Python | 👤 |
| DEC-32 | Clean Architecture con 4 capas y TypeORM | Requisito del proyecto | 👤 |
| DEC-33 | Vitest en lugar de Jest | Proyecto ESM; NestJS 12 lo trae por defecto en ese modo | 👤 |
| DEC-34 | El navegador nunca llama a Python | La clave interna quedaría expuesta | 💡 |
| DEC-35 | El correo se elige con una variable: `console`, `smtp` o `resend` | Sin dominio, Resend no llega a otras personas. Permite Gmail en la demo y Resend después | 🔧 |
| DEC-36 | Las membresías se consultan en cada petición y no van en el JWT | Una suspensión tiene efecto inmediato | 🔧 |
| DEC-37 | Los PR se encadenan y los aprueba otra persona | Permite avanzar sin esperar revisiones | 👤 |
| DEC-39 | Al arrancar se validan solo las variables que usa el código ya construido. Cada etapa agrega las suyas al validador y a `.env.example` | Exigir desde la etapa 0 variables de etapas futuras obliga a usar valores falsos | 🔧 |
| DEC-40 | `domain` y `application` no importan NestJS ni TypeORM. Los puertos se inyectan con tokens `Symbol` definidos en `domain`, y `<name>.module.ts`, en la raíz del módulo y fuera de las capas, los conecta con `useFactory`. `shared/` usa las mismas capas y reglas. Las fronteras se verifican con `eslint-plugin-boundaries` | Cumple I§4 sin que los casos de uso dependan del framework | 🔧 |
| DEC-41 | `details` de `VALIDATION_ERROR` es `[{ "field": "email", "messages": ["…"] }]`, con la ruta del campo anidado en notación de puntos. Códigos genéricos por estado: `BAD_REQUEST`, `UNAUTHORIZED`, `FORBIDDEN`, `NOT_FOUND`, `CONFLICT`, `TOO_MANY_REQUESTS`, `SERVICE_UNAVAILABLE` e `INTERNAL_ERROR` | El frontend necesita una forma fija para mostrar errores por campo | 🔧 |
| DEC-42 | `GET /api/v1/health` responde `200 { "status": "ok", "database": "up" }`, o `503 SERVICE_UNAVAILABLE` con el formato de error si la base no responde. No cuenta para el límite de intentos | Los sondeos deben distinguir un servidor sano de uno sin base, sin ser bloqueados | 🔧 |
| DEC-43 | Node.js 22: `engines` `^22.12.0` sin bloquear la instalación, `.nvmrc` con 22 y CI con Node 22 | Es la versión de I§3; quien desarrolla con una versión más nueva no queda bloqueado | 🔧 |
| DEC-44 | Cada DTO declara sus mensajes de validación en español. Los textos comunes viven en `shared/presentation/validation-messages.ts` y se reutilizan | class-validator escribe en inglés, y `details` se muestra a los usuarios | 🔧 |
| DEC-45 | El seed `legal` publica la versión fuera de producción. En producción la carga **sin publicar** mientras tenga espacios entre corchetes. Una versión nunca publicada se puede corregir; desde que se publica es inmutable, y un cambio exige una versión nueva | Nadie debe aceptar un texto incompleto, y se puede completar la v1.0 sin crear una v1.1. Ver PEN-09 | 🔧 |
| DEC-46 | El correo se normaliza a minúsculas en el código, y la base exige `email = lower(email)` además de ser único | Ni un error del código puede crear dos cuentas que solo cambien en mayúsculas | 🔧 |
| DEC-47 | `audit_logs` es de solo agregar: el puerto no ofrece editar ni borrar, y un trigger rechaza `UPDATE`, `DELETE` y `TRUNCATE`. Los datos sensibles de `metadata` se ocultan antes de guardar | La auditoría no sirve si se puede alterar | 🔧 |
| DEC-48 | Las contraseñas se protegen con argon2id detrás del puerto `PasswordHasher`, en `shared/`. Las llaves foráneas entre módulos se declaran con el nombre de la tabla, sin importar la entidad del otro módulo | Lo usan el seed y la etapa 2, y cambiar a `bcryptjs` tocaría un solo archivo. Mantiene DEC-40 | 🔧 |
| DEC-49 | Toda ruta exige sesión salvo que se marque como pública. El rol de administrador se lee de la base en cada petición, no del token | Olvidar una marca deja la ruta cerrada, no abierta. Quitar el rol tiene efecto inmediato | 🔧 |
| DEC-50 | `refresh` y `logout` exigen un `Origin` incluido en `CORS_ORIGINS`: si falta o es otro, `403 ORIGIN_NOT_ALLOWED`. Los cambios de sesión de una misma persona se procesan de a uno, bloqueando su fila | Con `SameSite=None` otro sitio podría enviar la cookie. Sin el bloqueo, un token nuevo podría escapar de una revocación simultánea | 🔧 |
| DEC-51 | El login siempre verifica una contraseña, aunque el correo no exista. La solicitud de recuperación responde siempre a los 2 segundos y envía el correo aparte | El tiempo de respuesta no revela qué correos están registrados | 🔧 |
| DEC-52 | Una cuenta `DELETED` se comporta como inexistente: `401`, sin un código propio. Un enlace inválido, usado, vencido o de otro tipo da siempre `400 INVALID_OR_EXPIRED_LINK`. Una cuenta sin activar no recibe enlaces de recuperación | No revela información, y nadie se salta la aceptación de términos de la activación | 🔧 |
| DEC-53 | Los errores esperados son `DomainError` (tipo, código y mensaje), sin conocer HTTP; el filtro global elige el estado. Sin términos publicados, el registro y la activación dan `503 TERMS_NOT_AVAILABLE` | `domain` y `application` siguen sin depender de NestJS (DEC-40) | 🔧 |
| DEC-54 | Contraseña de 8 a 128 caracteres. Fecha de nacimiento con máximo 120 años de antigüedad | Proteger una contraseña enorme sobrecargaría el servidor. Un año mal escrito no es una fecha real | 🔧 |
| DEC-55 | La `key` de un archivo es `<carpeta>/<id del dueño>/<aleatorio>.<extensión>`. La URL de subida dura 5 minutos y firma el tipo y el tamaño. Al guardar se lee el archivo y se comprueba su estructura de imagen; si no cumple, se borra. Una `key` ajena se rechaza **sin** borrarla. Borrar elimina todas las versiones | El `Content-Type` lo escribe el cliente. Borrar una `key` ajena permitiría destruir archivos de otros. Backblaze solo oculta lo que se borra por nombre | 🔧 |
| DEC-56 | Una contraseña incorrecta al cambiarla o al eliminar la cuenta da `400 VALIDATION_ERROR` en ese campo, no `401` | Ante un `401` el frontend renueva la sesión y repite la petición | 🔧 |
| DEC-57 | El script de CORS usa una llave temporal para todos los buckets, `STORAGE_CORS_*`, que se escribe solo en la terminal y se borra al terminar | Backblaze no permite que una llave limitada a un bucket cambie su configuración. La llave de la API sigue siendo la mínima | 🔧 |
| DEC-58 | Los cambios de estado hechos por administradores se procesan de a uno. Nadie cambia su propia cuenta desde `/admin`. Una cuenta `DELETED` solo se puede reactivar. El listado no muestra teléfono ni fecha de nacimiento | Dos administradores simultáneos no pueden dejar la plataforma sin ninguno. Son datos que no hacen falta para administrar | 🔧 |
| DEC-59 | `GET /legal/consents` devuelve el historial propio de consentimientos | La etapa 3 pide consultarlos y la ley permite pedir prueba de la autorización | 🔧 |
| DEC-60 | Cada etapa crea sus propias tablas. La rama `feat/full-db-schema`, que las crea todas en una migración, **no se fusiona**: queda solo como referencia. Sus restricciones e índices útiles están en cada etapa de `STAGES.md` | Fusionarla chocaría con la migración de cada etapa y dejaría tablas sin código ni pruebas. Una migración fusionada no se edita, así que cada ajuste posterior exigiría otra | 👤 |
| DEC-61 | Una sola membresía por persona y colegio: al volver se reactiva la misma fila, y las entradas y salidas quedan en auditoría. Clases y membresías se unen con llaves foráneas compuestas que incluyen `institution_id` | La base impide mezclar colegios aunque falle el código. Corrige `DATA_MODEL.md`, que decía que no era posible | 👤 |
| DEC-62 | El administrador local usa credenciales públicas, escritas en `README.md` y `.env.example`. En producción el seed rechaza toda contraseña que haya estado publicada en el repositorio | El equipo entra sin pedir claves. Las anteriores siguen en el historial de Git | 👤 |
| DEC-63 | Un colegio es invisible para quien no pertenece a él: `404`, igual que si no existiera. Un guard global lo comprueba en las rutas marcadas con `InstitutionRoles`, y cada consulta de miembros recibe el `institution_id` | Dos barreras: si una falla, la otra evita mezclar colegios. No revela qué colegios existen | 🔧 |
| DEC-64 | El colegio ve de sus miembros nombre, código, rol y fecha de ingreso, no el correo. Al nombrar profesor, una cuenta bloqueada responde igual que un código inexistente | Muchos miembros son menores, y agregar un dato después es más fácil que quitarlo | 🔧 |
| DEC-65 | Eliminar un colegio no cambia sus membresías: deja de existir para todos y, si se reactiva, cada persona recupera su lugar. Eliminar una cuenta sí termina sus membresías, y reactivarla no las devuelve | Eliminar un colegio por error se puede deshacer. En una cuenta, volver a un colegio lo decide el colegio | 🔧 |
| DEC-66 | Nadie, ni el administrador general, puede eliminar la cuenta de la última persona que administra un colegio: `409 LAST_INSTITUTION_ADMIN`. Solo cuenta otra con la cuenta activa. No aplica si el colegio está eliminado. Suspender o banear la cuenta sí se permite | Un colegio no debe quedar sin quien lo administre, y bloquear a alguien debe ser siempre posible. Ver PEN-14 | 🔧 |
| DEC-67 | El filtro por rol de colegio en `GET /admin/users` y la lista de miembros unen `users` con las membresías en SQL, por el nombre de la tabla y solo para leer | Buscar y paginar sobre dos tablas no se puede hacer con dos consultas separadas. Los módulos siguen sin importar entidades ajenas (DEC-48) | 🔧 |
| DEC-68 | Un colegio puede tener varias personas que lo administran. Solo el administrador general las agrega, por correo, o las retira. Una cuenta creada que aún no se activa cuenta como administradora. Un colegio eliminado que se quedó sin nadie no se reactiva hasta agregar a alguien. El enlace de activación se renueva para una persona concreta si hay varias sin activar | Permite reemplazar a quien administra sin dejar el colegio solo. Entregar el enlace de otra persona daría acceso a su cuenta. Resuelve PEN-14 | 👤 la regla, 🔧 el detalle |
| DEC-69 | Una clase es invisible para quien no la enseña ni administra su colegio: `404`, igual que si no existiera, también para otro profesor del mismo colegio. Sus estudiantes reciben `403`. Las solicitudes siguen la misma regla | Extiende DEC-63 a las clases: un profesor solo ve datos de sus estudiantes | 🔧 |
| DEC-70 | Quien pide entrar ve el nombre de la clase y del colegio en su solicitud, pero ningún otro dato hasta que lo aprueben. Un código que no sirve responde igual sin importar el motivo | Permite confirmar que el código era el correcto. Probar códigos no revela qué clases existen | 🔧 |
| DEC-71 | Los cambios de clases, solicitudes y membresías de un colegio se procesan de a uno, bloqueando su fila. El orden es siempre persona y luego colegio, y el permiso se comprueba otra vez después de esperar | Aprobar, archivar, retirar o eliminar a la vez no deja a nadie dentro por error, y dos operaciones no se bloquean entre sí | 🔧 |
| DEC-72 | Pedir entrar o salir permite 5 intentos por minuto **por persona**, no por IP | Un colegio entero puede compartir una IP. Con más de mil millones de códigos posibles, adivinar uno no es viable. El mismo mecanismo sirve para la cámara (etapa 10) | 👤 la regla, 🔧 el detalle |
| DEC-73 | Archivar una clase no se puede deshacer. Nombrar profesor o administrador a alguien cancela sus solicitudes pendientes en ese colegio. Volver a nombrar a un profesor no le devuelve sus clases. Bloquear una cuenta no cancela sus solicitudes, y su salida sí se puede aprobar | Son casos que los documentos no cubrían. Quien vuelve recibe sus clases del colegio | 🔧 |
| DEC-74 | No se envía correo al aprobar o rechazar una solicitud de clase. Queda fuera del MVP | La persona lo ve en sus solicitudes | 👤 |
| DEC-75 | Desde la primera publicación, el slug y el tipo quedan fijos, aunque el contenido vuelva a borrador o se archive. Cambiar el video de algo publicado lo devuelve a borrador y borra quién lo revisó | El modelo de la cámara y los enlaces usan el slug. La revisión era del video anterior | 👤 la regla, 🔧 el detalle |
| DEC-76 | Una seña de una frase publicada no se archiva ni vuelve a borrador: `409`, con la lista de frases. Una frase no puede contener otra frase, y tiene máximo 20 señas | Una frase publicada siempre se puede ver completa | 👤 la regla, 🔧 el detalle |
| DEC-77 | El video se comprueba por su estructura: MP4 completo, con una pista de imagen. No se comprueba el códec. Un archivo pertenece a un solo contenido, y la base lo exige | El `Content-Type` lo escribe el cliente. Al reemplazar un archivo se borra el anterior, así que compartirlo dañaría otro contenido | 👤 la regla, 🔧 el detalle |
| DEC-78 | Publicar un contenido archivado lo recupera, con las mismas comprobaciones | Archivar por error se puede deshacer sin otro endpoint | 🔧 |
| DEC-79 | `content:import` está en modo de prueba salvo que se escriba la palabra `apply`. Solo cambia borradores; lo publicado y lo archivado no se tocan. Si dos textos dan el mismo identificador (`Papa` y `Papá`), la fila falla | En PowerShell una opción con guiones puede perderse: así, un error no importa nada. Un video no debe terminar en otra seña | 👤 el comando, 🔧 el detalle |
| DEC-80 | `GET /levels` omite `unlocked` y `games` hasta la etapa 7. `masteredPercent` se redondea hacia abajo | Un valor inventado se tomaría por real. Un 79,6 % no debe parecer el 80 % que abre el siguiente nivel | 👤 la omisión, 🔧 el redondeo |

---

## 2. Pendientes

| ID | Tema | Responsable | Cuándo | Mientras tanto |
|---|---|---|---|---|
| PEN-01 | Correo para la demo: crear una cuenta de Gmail del equipo con contraseña de aplicación | Andrés | Etapa 12 | `console` |
| PEN-02 | Cuenta de AWS: quién la crea y administra. Revisar las condiciones vigentes del plan gratuito al crearla | Equipo | Etapa 12 | Todo se prueba en local |
| PEN-03 | Contrato v2 de reconocimiento: frames, mano izquierda y derecha, versión del modelo | Héctor | Antes de entrenar señas con movimiento | NestJS usa la v1 |
| PEN-04 | Mover Python a `recognition/` | Héctor | Cuando no tenga PR abiertos | Se queda en la raíz |
| PEN-05 | Slugs del modelo iguales a los del catálogo | Héctor | Antes de entrenar | Modo simulado |
| PEN-06 | Quién valida que cada video muestra la seña correcta | Equipo | Antes de publicar contenido | Contenido en borrador |
| PEN-07 | Lista de palabras y frases de los niveles intermedio y avanzado, con el orden de las frases en LSC | Yualinis | Etapa 6 en adelante | Solo el abecedario |
| PEN-08 | Pasar los videos de Google Drive a Backblaze | Quien crea los videos | Desde la etapa 6 | Se cargan desde la aplicación |
| PEN-09 | Revisar los textos legales y completar los datos del responsable | Yaila y docente | Antes de publicar | Borrador v1.0 |
| PEN-10 | Regla de Amplify que redirige `/api` al backend, y prueba de sesión en Safari | Luis y Andrés | Etapa 12 | En local no hace falta |
| PEN-11 | El PR #1 dice incluir la base de datos, pero solo trae Python. Preguntar si ese código existe | Andrés | **Resuelto** (2026-12-23) | No existe en ninguna rama; se construye desde cero |
| PEN-12 | Confirmar las decisiones marcadas 🔧 | Andrés y equipo | Antes de la etapa que las usa | Se aplican como están. Confirmadas por Andrés: DEC-24, DEC-28, DEC-36 y DEC-63 a DEC-73 (2026-12-29) |
| PEN-13 | Crear en Backblaze el bucket privado y su llave, completar `STORAGE_*` y ejecutar los scripts de CORS y comprobación | Andrés | **Resuelto** (2026-12-29) | `storage:cors` y `storage:check` terminaron bien, con las 9 comprobaciones en OK. El CORS se repite en la etapa 12 con la dirección pública |
| PEN-14 | Cómo agregar o cambiar a quien administra un colegio | Andrés | **Resuelto** (2026-12-29) | Ver DEC-68 |
| PEN-15 | Revisar qué señas tienen movimiento, empezando por el abecedario, y cuáles sirven para la cámara | Alguien que domine LSC | Antes de publicar cada seña | Todas quedan `STATIC` y sin cámara |

---

## 3. Riesgos aceptados

| ID | Riesgo | Alcance | Qué hacer antes de un uso real |
|---|---|---|---|
| R-01 | Una casilla no comprueba que quien acepta sea el representante legal | Aceptado para el MVP académico | Verificar con un correo al acudiente o una autorización firmada a través del colegio |
| R-02 | La ley colombiana permite pedir la supresión de datos personales, y la aplicación solo inactiva la cuenta | Aceptado para el MVP académico | Agregar anonimización y un plazo de conservación, con asesoría legal |
| R-03 | Videos de señas creados con IA pueden enseñar errores | Se mitiga con el estado borrador | Validación por una persona que domine LSC, idealmente sorda |
| R-04 | El plan gratuito de Render apaga el servicio sin uso | Primera respuesta lenta | Endpoint de estado que lo despierta |
| R-05 | Quien escriba mal su correo al registrarse no podrá recuperar la cuenta | No se verifica el correo | Agregar verificación cuando haya dominio |
| R-06 | El límite de intentos vive en la memoria de cada instancia | Protección parcial | Almacén compartido |
| R-07 | El registro responde `EMAIL_TAKEN`, así que se puede saber si un correo está registrado | Aceptado para el MVP: sin verificar el correo no hay otra forma clara de avisar | Verificar el correo y responder igual en ambos casos |
| R-08 | Un access token ya emitido sirve hasta 15 minutos después de cerrar sesión o cambiar la contraseña | Aceptado para el MVP. Suspender, banear o eliminar la cuenta sí corta el acceso al instante | Lista de tokens revocados o tokens más cortos |

---

## 4. Cómo agregar una decisión

Usa el siguiente número libre, escribe la decisión y su porqué en una línea, e indica si reemplaza a otra. No borres decisiones: marca **Reemplazada por DEC-XX**.
