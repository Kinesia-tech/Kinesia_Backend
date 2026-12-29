# Historias de usuario de Kinesia, versión 3

Actualiza el plan "KINESIA v2 (LSC)" con las decisiones del 22 de diciembre de 2026. Los números `HU-01` a `HU-24` no cambian, para no perder los enlaces de Jira.

**Marcas**

| Marca | Significado |
|---|---|
| 🆕 | Nueva |
| ✏️ | Cambió |
| 🔁 | Reemplazada por otra solución |
| ❌ | Se retira |
| ✅ | Igual que en el plan original |

Entre paréntesis se cita la decisión que explica el porqué (`DECISIONS.md`).

---

## 1. Resumen de los cambios

El plan original describía bien los juegos y la división del trabajo, pero suponía que cada persona tiene un solo rol y que las inscripciones son directas. Al definir cómo funcionará con colegios aparecieron funciones que no estaban escritas y otras que se contradecían.

**1. Una persona, varios espacios.** Antes la cuenta era de estudiante, profesor o colegio. Ahora cada persona tiene una sola cuenta, con un espacio personal que siempre conserva y un rol en cada colegio. Así puede estar en varios, y suspender uno no borra lo demás. (DEC-01)

**2. Nadie se registra como profesor.** Lo nombra el colegio o el administrador, porque un profesor ve datos de menores. (DEC-03)

**3. "Curso" y "clase" son cosas distintas.** Curso es el nivel de contenido; clase es el salón. (DEC-02)

**4. Entrar y salir de una clase necesita aprobación.** Antes bastaba el código. (DEC-05, DEC-12)

**5. El profesor asigna tareas.** Elige un nivel, una fecha límite y un puntaje mínimo. No existía en el plan. (DEC-07)

**6. Hay dos progresos.** El personal suma todo; el de cada clase empieza en cero. (DEC-08, DEC-09)

**7. Los niveles se desbloquean** al dominar el 80 % del anterior, y el puntaje tiene una fórmula definida que calcula el servidor. (DEC-10, DEC-16 a DEC-20)

**8. El administrador carga los videos** desde la aplicación. Antes era un script. (DEC-29)

**9. La cámara es una práctica extra.** No da puntos ni bloquea el avance. (DEC-14)

**10. Cambia la infraestructura.** Se reemplazan EC2, Caddy, RDS, S3 y CloudFront por Amplify, Render, Neon y Backblaze, porque no hay presupuesto. (DEC-31)

**11. Andrés construye todo el backend de NestJS,** incluidas tablas y endpoints que estaban asignados a Yaila. Héctor mantiene el reconocimiento en Python.

---

## 2. Mapa de cambios

| Historia | Tema | Estado | Qué cambia |
|---|---|---|---|
| HU-01 | Tablas de identidad | ✏️ | Nuevas tablas y responsable |
| HU-02 | Login y permisos | ✏️ | Roles por colegio, códigos, sesión, Vitest |
| HU-03 | Pantallas de acceso | ✏️ | Sin rol en el registro; edad y términos |
| HU-04 | Servicio FastAPI | ✅ | Entregada; quedan ajustes de contrato |
| HU-05 | Currículo y bocetos | ✏️ | El catálogo vive en la base |
| HU-06 | Pruebas de API | ✏️ | 5 tipos de usuario |
| HU-07 | Colegios, cuentas y clases | ✏️ | Aprobaciones y varios profesores |
| HU-08 | Pantallas de gestión | ✏️ | Solicitudes, tareas y videos |
| HU-09 | Contenido y videos | ✏️ | Backblaze y estado borrador |
| HU-10 | Abecedario, niveles y perfil | ✏️ | Desbloqueo; solicitud para unirse |
| HU-11 | Modelo de señas fijas | ✏️ | Solo los identificadores |
| HU-12 | Revisión de videos y flujos | ✏️ | Revisión antes de publicar |
| HU-13 | Juegos y puente con la cámara | ✏️ | Corrige el servidor |
| HU-14 | Parejas y Deletreo | ✏️ | 7 preguntas; sin corregir en el navegador |
| HU-15 | Elige la correcta e Imita el modelo | ✏️ | Segunda oportunidad; cámara opcional |
| HU-16 | Modelo de señas con movimiento | ✏️ | Requiere un nuevo contrato |
| HU-17 | Privacidad | ✏️ | Menores y eliminación lógica |
| HU-18 | Pruebas de juegos | ✏️ | Reglas nuevas |
| HU-19 | Armar frases | ✏️ | Es un juego con ronda y puntaje |
| HU-20 | Progreso de la clase | ✏️ | Por clase y colegio |
| HU-21 | Pantallas de progreso | ✏️ | Totales dinámicos |
| HU-22 | Calibración de la cámara | ✏️ | Se publica en Render |
| HU-23 | Publicación | 🔁 | Nueva infraestructura |
| HU-24 | Pruebas finales | ✏️ | Recorrido actualizado |
| HU-25 | Recuperar contraseña y activar cuenta | 🆕 | No existía |
| HU-26 | Editar perfil | 🆕 | El frontend lo tenía, Jira no |
| HU-27 | Solicitudes de ingreso y salida | 🆕 | Regla del colegio |
| HU-28 | Tareas de clase | 🆕 | Pedido del equipo |
| HU-29 | Administrar contenido | 🆕 | Reemplaza el script de carga |
| HU-30 | Puntaje, dominio y desbloqueo | 🆕 | No estaba definido |
| HU-31 | Auditoría | 🆕 | Control de acciones |
| HU-32 | Contrato de integración | 🆕 | Para trabajar en paralelo |

---

## 3. Historias existentes

Las historias del backend están completas. En las demás se muestra solo lo que cambia; sus subtareas no mencionadas siguen como en el plan original.

### EP-01. Base del proyecto

#### ✏️ HU-01. Tablas de identidad
*Como equipo, queremos una base de datos con migraciones para construir sobre el mismo modelo.*

**Responsable:** Andrés ✏️ (antes Yaila) · **Etapa:** 1

- **Escenario 1.** *Dada* una base vacía, *cuando* se ejecutan las migraciones, *entonces* existen las tablas de usuarios, sesiones, consentimientos y auditoría, sin permitir correos o códigos repetidos.
- **Escenario 2.** *Dado* un compañero que clona el proyecto, *cuando* ejecuta Docker, migraciones y seeds, *entonces* puede entrar con el administrador general.

| Subtarea | Marca | Cambio |
|---|---|---|
| 1. Diagrama de tablas | ✏️ | Es `DATA_MODEL.md`, con 24 tablas |
| 2. IDs y campos únicos | ✏️ | `user_code` reemplaza a `account_code` |
| 3. Roles y estados | ✏️ | El rol de colegio va en la membresía (DEC-01) |
| 4. Docker Compose | ✅ | |
| 5. Migraciones TypeORM | ✅ | |
| 6. Migración y seed | ✏️ | Colegios y clases pasan a las etapas 4 y 5 |

#### ✏️ HU-02. Login, sesión y permisos
*Como usuario, quiero entrar de forma segura y acceder solo a lo que me corresponde.*

**Responsable:** Andrés · **Etapas:** 0 y 2

- **Escenario 1.** ✏️ *Dada* una persona con datos válidos, *cuando* se registra, *entonces* queda como estudiante, con código `KIN-`, su consentimiento guardado y la sesión iniciada.
- **Escenario 2.** 🆕 *Dado* un menor de 18 sin la declaración del representante legal, *cuando* se registra, *entonces* recibe un error y la cuenta no se crea.
- **Escenario 3.** ✏️ *Dada* una cuenta suspendida o baneada con un token vigente, *cuando* hace una petición, *entonces* recibe `403` de inmediato.
- **Escenario 4.** 🆕 *Dado* un refresh token ya usado, *cuando* alguien lo reutiliza, *entonces* se cierran todas las sesiones de esa familia.

| Subtarea | Marca | Cambio |
|---|---|---|
| 1. Clean Architecture | ✅ | |
| 2. Entidad `User` | ✏️ | Fecha de nacimiento, teléfono y foto |
| 3. Generador de códigos | ✏️ | `KIN-`, `INS-`, `CLS-` (DEC-28) |
| 4. Registro, login, refresh, perfil | ✏️ | Refresh rotativo en cookie (DEC-22) |
| 5. Guards | ✏️ | Se agrega el de membresía |
| 6. Swagger y pruebas | ✏️ | Vitest (DEC-33) |

#### ✏️ HU-03. Pantallas de acceso
**Responsable:** Luis

| Subtarea | Marca | Cambio |
|---|---|---|
| 3. Axios y sesión | ✏️ | Token en memoria; refresh con cookie |
| 4. Rutas por rol | ✏️ | Dependen del espacio elegido; se agrega un selector |
| 6. Login y registro | ✏️ | Sin elegir rol ni nivel; se agregan fecha de nacimiento, términos y declaración del representante |

### EP-02. Colegios y clases

#### ✏️ HU-07. Colegios, cuentas y clases
*Como administrador, colegio o profesor, quiero gestionar mi espacio y a sus personas.*

**Responsable:** Andrés · **Etapas:** 3, 4 y 5

- **Escenario 1.** ✏️ *Dado* el administrador general, *cuando* crea un colegio, *entonces* recibe un enlace de activación para entregarlo, y el colegio define su propia contraseña.
- **Escenario 2.** ✏️ *Dado* un colegio suspendido, *cuando* alguien entra a ese espacio, *entonces* recibe `403`, pero conserva su cuenta personal y sus otros colegios.
- **Escenario 3.** ✏️ *Dado* un colegio, *cuando* nombra profesor a una persona con su código `KIN-`, *entonces* esa persona obtiene el rol solo en ese colegio.
- **Escenario 4.** 🆕 *Dada* una clase cuyo profesor se retira, *cuando* el colegio asigna otro, *entonces* la clase, sus estudiantes y su progreso continúan.
- **Escenario 5.** 🆕 *Dados* dos colegios, *cuando* uno intenta ver datos del otro, *entonces* no obtiene ninguno.

| Subtarea | Marca | Cambio |
|---|---|---|
| 1. Endpoints de colegios | ✏️ | Enlace de activación (DEC-23, DEC-24) |
| 2. Endpoints de cuentas | ✏️ | Ya no se crean cuentas manuales de profesor o estudiante |
| 3. Bloqueo inmediato | ✅ | |
| 4. Vincular profesores | ✏️ | Código `KIN-`; puede estar en varios colegios |
| 5. Crear y editar salones | ✏️ | También los crea el colegio; varios profesores (DEC-06) |
| 6. Unir estudiantes | 🔁 | Pasa a la HU-27. Se retira agregar por código `EST-` (DEC-12) |
| 7. Aislamiento | ✏️ | Se prueba entre colegios y entre clases |

#### ✏️ HU-08. Pantallas de gestión
**Responsable:** Luis

| Subtarea | Marca | Cambio |
|---|---|---|
| 1. Colegios | ✏️ | Mostrar y copiar el enlace de activación una vez |
| 2. Cuentas | ✏️ | Sin crear usuarios |
| 3. Panel del colegio | ✏️ | Clases, profesores, solicitudes y progreso |
| 4. Clases del profesor | ✏️ | "Clase", no "curso" |
| 5. Estudiantes de una clase | ✏️ | Solicitudes pendientes en lugar de agregar por código |
| 7. Tareas de la clase | 🆕 | Ver HU-28 |
| 8. Carga y publicación de videos | 🆕 | Ver HU-29 |

#### ✏️ HU-20. Progreso de la clase
*Como profesor o colegio, quiero ver el avance de mis estudiantes para saber quién necesita ayuda.*

**Responsable:** Andrés · **Etapa:** 9

- **Escenario 1.** ✏️ *Dado* un profesor, *cuando* abre una clase, *entonces* ve estudiantes activos, tareas aprobadas y señas dominadas **en esa clase**.
- **Escenario 2.** ✏️ *Dado* un estudiante que también practica por su cuenta, *cuando* su profesor consulta su avance, *entonces* **no** ve esa práctica personal.
- **Escenario 3.** 🆕 *Dado* un colegio, *cuando* abre su resumen, *entonces* ve todas sus clases y ninguna de otro colegio.

| Subtarea | Marca | Cambio |
|---|---|---|
| 1 y 2. Resumen de la clase | ✏️ | Usa el progreso de clase (DEC-08) |
| 3 y 4. Lista y detalle | ✏️ | Incluye resultados de tareas |
| 5. Seguridad | ✏️ | Agrega el acceso del colegio |

#### ✏️ HU-21. Pantallas de progreso
**Responsable:** Luis. El estudiante ve su progreso personal y, aparte, el de cada clase. El texto "X de 100" pasa a usar el total que devuelve la API (DEC-21).

### EP-03. Contenido

#### ✏️ HU-05. Currículo y bocetos
**Responsable:** Yualinis

| Subtarea | Marca | Cambio |
|---|---|---|
| 1 a 3. `curriculum_lsc.json` | ✏️ | Es la lista de trabajo; el catálogo oficial vive en la base. Usa los slugs de `INSTRUCTIONS.md`, sección 9: `letra-enie`, `numero-5` |
| 3. Frases | ✏️ | Señas en el **orden de la LSC**, que puede diferir del español |
| 5 y 6. Pantallas de juegos | ✏️ | 7 preguntas, segunda oportunidad y cámara como práctica extra |
| 7. Pantallas de tareas y solicitudes | 🆕 | |

#### ✏️ HU-09. Contenido y videos
*Como estudiante, quiero ver las señas en video para aprenderlas.*

**Responsables:** Andrés (backend) ✏️ y quien crea los videos · **Etapa:** 6

- **Escenario 1.** ✏️ *Dado* un contenido publicado, *cuando* un usuario lo abre, *entonces* recibe un enlace temporal que reproduce el video en celular y computador.
- **Escenario 2.** 🆕 *Dado* un contenido en borrador, *cuando* un estudiante consulta el diccionario o juega, *entonces* no aparece.
- **Escenario 3.** ✏️ *Dado* que se publican señas nuevas, *cuando* se consultan los niveles, *entonces* los totales cambian solos.

| Subtarea | Marca | Cambio |
|---|---|---|
| 1. Tablas de contenido | ✏️ | Incluye las señas de cada frase |
| 2. S3 y CloudFront | 🔁 | Backblaze B2, privado (DEC-31) |
| 3. Comprimir videos | ✅ | |
| 4 y 5. Subida y carga por script | 🔁 | Pantalla del administrador (HU-29). El seed crea el abecedario en borrador, y `content:import` carga una carpeta con un CSV (DEC-79) |
| 6. Endpoints de lectura | ✏️ | `/levels`, `/categories`, `/contents` |
| 7. Revisar enlaces | ✏️ | Revisa que los archivos existan |

#### ✏️ HU-10. Abecedario, niveles y perfil
**Responsable:** Yualinis

| Subtarea | Marca | Cambio |
|---|---|---|
| 3. Explorar niveles | ✏️ | El diccionario está abierto; los juegos muestran su bloqueo (DEC-13) |
| 4. Perfil | ✏️ | Código `KIN-`; ver HU-26 |
| 5. Unirme a una clase | ✏️ | Envía una solicitud y muestra su estado |

#### ✏️ HU-19. Armar frases
*Como estudiante de nivel avanzado, quiero ordenar señas para formar frases.*

**Responsables:** Yualinis (pantallas) y Andrés (backend) · **Etapas:** 6 y 7

- **Escenario 1.** ✏️ *Dado* el juego Armar frases, *cuando* ordeno las fichas, *entonces* el servidor valida el orden y puntúa como en los demás juegos.
- **Escenario 2.** ✅ *Dada* una frase, *cuando* la repaso seña por seña, *entonces* puedo marcarla como practicada.

El backend agrega el tipo `PHRASE_BUILDER` y las señas que componen cada frase (DEC-15).

### EP-04. Reconocimiento

**Responsable:** Héctor. Detalles en `RECOGNITION_CONTRACT.md`.

| Historia | Marca | Cambio |
|---|---|---|
| HU-04. Servicio base | ✅ | Entregada. Usa un modelo simulado, como estaba previsto |
| HU-11. Señas fijas | ✏️ | Las etiquetas deben ser los slugs del catálogo. Hoy N y Ñ quedan iguales y el catálogo no tiene letras |
| HU-16. Señas con movimiento | ✏️ | El contrato actual no permite enviar varios frames: definirlo **antes** de entrenar |
| HU-22. Calibración | ✏️ | Se publica en Render, no en EC2 |

### EP-05. Juegos

#### ✏️ HU-13. Juegos, progreso y puente con la cámara
*Como estudiante, quiero jugar y que mi avance se guarde correctamente.*

**Responsable:** Andrés · **Etapas:** 7 y 10

- **Escenario 1.** ✏️ *Dada* una ronda de 7 preguntas, *cuando* respondo, *entonces* el servidor decide si acerté y no envía las soluciones antes de tiempo.
- **Escenario 2.** 🆕 *Dada* una pregunta fallada, *cuando* termino las 7, *entonces* puedo responderla una vez más por menos puntos.
- **Escenario 3.** 🆕 *Dada* una ronda abandonada, *cuando* no la termino, *entonces* no afecta mi progreso.
- **Escenario 4.** ✅ *Dado* un usuario sin consentimiento de cámara, *cuando* intenta evaluar una seña, *entonces* recibe `403`.
- **Escenario 5.** ✏️ *Dado* que Python no responde, *cuando* evalúo una seña, *entonces* recibo un aviso claro y el resto de la aplicación sigue funcionando.

| Subtarea | Marca | Cambio |
|---|---|---|
| 1. Tablas de juegos | ✏️ | `game_rounds` y `round_questions` |
| 2 y 3. Generar rondas | ✏️ | Un solo endpoint para todos los juegos. *Imita el modelo* ya no es una ronda |
| 4. Guardar partida | 🔁 | Se corrige y guarda respuesta por respuesta (DEC-16) |
| 5. Progreso | ✏️ | Personal y de clase |
| 6. Conexión con FastAPI | ✏️ | Con modo simulado para no depender de Héctor |
| 7. Consentimiento | ✅ | |

#### ✏️ HU-14 y HU-15. Pantallas de juegos
**Responsables:** Yualinis y Luis

| Subtarea | Marca | Cambio |
|---|---|---|
| HU-14.2 Parejas | ✏️ | 7 parejas; cada par se envía a la API |
| HU-14.4 Validación del deletreo | ✏️ | La hace el servidor. Se retira la pista "ver primera letra", porque alteraría el puntaje (DEC-38) |
| HU-14.5 Resultados | ✏️ | Muestra señas dominadas, nivel desbloqueado y estado de la tarea |
| HU-15.1 Elige la correcta | ✏️ | 7 preguntas y segunda oportunidad |
| HU-15.3 MediaPipe | ✏️ | Enviar también si es mano izquierda o derecha |
| HU-15.5 Imita el modelo | ✏️ | Práctica extra sin puntaje; avisar si el resultado es simulado; consultar el estado al abrir |

### EP-06. Privacidad, calidad y publicación

#### ✏️ HU-17. Privacidad y consentimientos
*Como usuario, quiero saber cómo se usan mis datos y controlar mis permisos.*

**Responsables:** Yaila (textos), Andrés (backend) ✏️ y Luis (pantallas) · **Etapas:** 1, 2, 3 y 10

- **Escenario 1.** ✏️ *Dada* una persona que se registra, *cuando* acepta los términos, *entonces* se guarda la versión, la fecha y si aceptó por sí misma o como representante de un menor.
- **Escenario 2.** ✅ *Dado* un usuario que retira el permiso de cámara, *cuando* vuelve a la práctica, *entonces* se le pide otra vez.
- **Escenario 3.** ✏️ *Dado* un usuario que elimina su cuenta, *cuando* confirma con su contraseña, *entonces* pierde el acceso y sus datos se conservan inactivos por auditoría.

| Subtarea | Marca | Cambio |
|---|---|---|
| 1. Tabla de consentimientos | ✏️ | Pasa a la etapa 1, porque el registro la necesita |
| 2. Textos legales | ✏️ | Hay un borrador en `LEGAL_DRAFT.md`; incluye menores (DEC-25) |
| 3. Endpoints | ✏️ | Ver `FRONTEND_INTEGRATION.md` |
| 4. Eliminar cuenta | ✏️ | Eliminación lógica (DEC-27) |
| 5 y 6. Pantallas | ✏️ | Declaración de representante legal en el registro |
| 7. Revisar registros | ✅ | |

#### 🔁 HU-23. Publicación
*Como equipo, queremos publicar Kinesia sin costo para que se pueda usar desde internet.*

**Responsables:** Andrés (NestJS, Neon, Backblaze), Héctor (Render) y Luis (frontend) · **Etapa:** 12

- **Escenario 1.** ✏️ *Dada* la aplicación publicada, *cuando* una persona se registra, juega y recarga, *entonces* su sesión y progreso se mantienen, también en Safari.
- **Escenario 2.** ✏️ *Dada* una petición a Python sin la clave interna, *cuando* llega desde internet, *entonces* se rechaza.

| Subtarea original | Marca | Ahora |
|---|---|---|
| 1. Frontend en Amplify | ✏️ | Se agrega la regla `/api` |
| 2. RDS | 🔁 | Neon |
| 3 y 4. EC2, Docker y Caddy | 🔁 | NestJS en Amplify y Python en Render |
| 5. Variables, migraciones y datos | ✅ | |
| 6. CORS y cámara en celular | ✏️ | CORS de Backblaze |
| 7. Alerta de presupuesto y CI | ✏️ | Un workflow propio para `api/` |

#### ✏️ HU-06, HU-12, HU-18 y HU-24. Calidad
**Responsable:** Luigi

| Historia | Cambio |
|---|---|
| HU-06 | La tabla de permisos usa la matriz de `INSTRUCTIONS.md`, sección 7 |
| HU-12 | Revisar cada video **antes** de publicarlo, con alguien que domine LSC (PEN-06) |
| HU-18 | Probar puntaje, segunda oportunidad, desbloqueo y ronda abandonada |
| HU-24 | Recorrido: administrador crea colegio → colegio activa la cuenta y nombra profesor → se crea la clase → el estudiante solicita → lo aprueban → recibe una tarea → juega y aprueba → el profesor ve el resultado |

---

## 4. Historias nuevas

Los puntos son una propuesta; el equipo los confirma en Jira.

#### 🆕 HU-25. Recuperar contraseña y activar cuenta
*Como usuario, quiero un enlace seguro para definir mi contraseña si la olvidé o si mi cuenta es nueva.*

**Épica:** EP-01 · **Puntos:** 3 · **Responsables:** Andrés y Luis · **Etapa:** 2
**Por qué:** sin esto, olvidar la contraseña significaba perder la cuenta.

- **Escenario 1.** *Dado* un correo, exista o no, *cuando* pido recuperar la contraseña, *entonces* veo el mismo mensaje.
- **Escenario 2.** *Dado* un enlace válido, *cuando* defino otra contraseña, *entonces* se cierran mis sesiones y el enlace deja de servir.
- **Escenario 3.** *Dado* un colegio nuevo, *cuando* abre su enlace de activación, *entonces* define su contraseña y puede entrar.

**Subtareas:** 1. Tokens de un solo uso. 2. Envío de correo con adaptadores. 3. Endpoints. 4. Pantallas. 5. Pruebas de enlace vencido y repetido.

#### 🆕 HU-26. Editar perfil
*Como usuario, quiero actualizar mis datos, mi foto y mi contraseña.*

**Épica:** EP-01 · **Puntos:** 3 · **Responsables:** Andrés y Luis · **Etapa:** 3
**Por qué:** el frontend ya lo tenía, pero sin historia ni backend.

- **Escenario 1.** *Dado* mi perfil, *cuando* cambio mi nombre, teléfono o foto, *entonces* los veo actualizados al volver a entrar.
- **Escenario 2.** *Dado* que cambio mi contraseña, *cuando* confirmo la actual, *entonces* se cierran mis otras sesiones.
- **Escenario 3.** *Dado* un archivo que no es imagen o es muy pesado, *cuando* lo subo, *entonces* se rechaza.

**Subtareas:** 1. Almacenamiento privado. 2. Endpoints. 3. Pantallas. 4. Pruebas.

#### 🆕 HU-27. Solicitudes de ingreso y salida
*Como colegio o profesor, quiero aprobar quién entra y sale de mis clases.*

**Épica:** EP-02 · **Puntos:** 5 · **Responsables:** Andrés y Luis · **Etapa:** 5
**Por qué:** el colegio debe controlar quién está en sus clases.

- **Escenario 1.** *Dado* un código de clase válido, *cuando* lo envío, *entonces* mi solicitud queda pendiente y aún no veo la clase.
- **Escenario 2.** *Dada* una solicitud, *cuando* el profesor o el colegio la aprueba, *entonces* quedo en la clase y en el colegio.
- **Escenario 3.** *Dado* un estudiante que quiere salir, *cuando* lo solicita, *entonces* sigue en la clase hasta que lo aprueben.
- **Escenario 4.** *Dado* un estudiante en una sola clase, *cuando* se aprueba su salida, *entonces* termina su vínculo con el colegio y conserva su espacio personal.

**Subtareas:** 1. Tablas y reglas. 2. Endpoints. 3. Pantalla del estudiante. 4. Bandeja de solicitudes. 5. Pruebas de solicitudes simultáneas.

#### 🆕 HU-28. Tareas de clase
*Como profesor, quiero asignar un nivel con fecha límite y puntaje mínimo para guiar a mi clase.*

**Épica:** EP-02 · **Puntos:** 8 · **Responsables:** Andrés y Luis · **Etapa:** 8
**Por qué:** es lo que diferencia aprender en una clase de aprender por cuenta propia.

- **Escenario 1.** *Dada* una clase, *cuando* asigno un nivel, *entonces* cada estudiante ve la tarea con su fecha y puntaje mínimo.
- **Escenario 2.** *Dado* un estudiante que ya avanzó por su cuenta, *cuando* recibe la tarea, *entonces* empieza en cero dentro de ella.
- **Escenario 3.** *Dada* una tarea, *cuando* alcanzo el puntaje mínimo, *entonces* queda aprobada y se abre la siguiente.
- **Escenario 4.** *Dada* una tarea vencida, *cuando* la apruebo después, *entonces* aparece como aprobada tarde.
- **Escenario 5.** *Dado* un nivel bloqueado en mi ruta personal, *cuando* mi profesor lo asigna, *entonces* puedo jugarlo desde la tarea.

**Subtareas:** 1. Tablas. 2. Cálculo de puntaje y estados. 3. Endpoints. 4. Pantallas del profesor. 5. Pantallas del estudiante. 6. Pruebas.

#### 🆕 HU-29. Administrar contenido y videos
*Como administrador general, quiero cargar videos y asociarlos a una letra, palabra o frase para ampliar el catálogo sin programar.*

**Épica:** EP-03 · **Puntos:** 5 · **Responsables:** Andrés y Luis · **Etapa:** 6
**Por qué:** los videos se crean poco a poco y no deberían requerir un cambio de código.

- **Escenario 1.** *Dado* el administrador, *cuando* carga un MP4 válido y lo asocia, *entonces* queda como borrador.
- **Escenario 2.** *Dado* cualquier otro usuario, *cuando* intenta cargar un video, *entonces* recibe `403`.
- **Escenario 3.** *Dado* un borrador revisado, *cuando* se publica, *entonces* aparece en el diccionario y en los juegos.
- **Escenario 4.** *Dada* una frase, *cuando* la creo, *entonces* indico sus señas en el orden de la LSC.

**Subtareas:** 1. Subida directa con URL firmada. 2. Validación del archivo. 3. Endpoints de contenido. 4. Pantalla de carga. 5. Publicar y archivar.

#### 🆕 HU-30. Puntaje, dominio y desbloqueo
*Como estudiante, quiero reglas claras de puntaje y avance para saber cómo progreso.*

**Épica:** EP-05 · **Puntos:** 5 · **Responsable:** Andrés · **Etapa:** 7
**Por qué:** el plan pedía puntaje y progreso, sin decir cómo se calculan.

- **Escenario 1.** *Dada* una respuesta correcta al primer intento, *cuando* respondo rápido, *entonces* obtengo entre 70 y 100 puntos.
- **Escenario 2.** *Dada* una respuesta correcta en la segunda oportunidad, *entonces* obtengo 40 puntos.
- **Escenario 3.** *Dada* una seña con 3 aciertos al primer intento y 80 % o más, *entonces* queda dominada.
- **Escenario 4.** *Dado* el 80 % de un nivel dominado, *entonces* se abre el siguiente y no se vuelve a bloquear.

**Subtareas:** 1. Reglas puras con pruebas. 2. Disponibilidad de juegos por nivel. 3. Guardado del desbloqueo. 4. Mostrar el avance.

#### 🆕 HU-31. Auditoría
*Como administrador o colegio, quiero saber quién hizo cada cambio importante.*

**Épica:** EP-06 · **Puntos:** 3 · **Responsable:** Andrés · **Etapas:** 1 y 11
**Por qué:** hay datos de menores y varias personas con permisos.

- **Escenario 1.** *Dado* un cambio de estado, de profesor o de solicitud, *cuando* ocurre, *entonces* queda registrado quién, qué y cuándo.
- **Escenario 2.** *Dado* un colegio, *cuando* consulta su registro, *entonces* ve solo lo suyo.

**Subtareas:** 1. Tabla y servicio. 2. Registro en cada acción. 3. Consulta.

#### 🆕 HU-32. Contrato de integración
*Como equipo de frontend, queremos un contrato claro para conectar las pantallas sin esperar todo el backend.*

**Épica:** EP-06 · **Puntos:** 2 · **Responsable:** Andrés · **Etapas:** todas; cierre en la 11
**Por qué:** los dos equipos trabajan en paralelo y con agentes de IA.

- **Escenario 1.** *Dado* un endpoint terminado, *cuando* se revisa su PR, *entonces* la guía y Swagger coinciden con el código.
- **Escenario 2.** *Dada* una duda que el contrato no resuelve, *cuando* un agente la encuentra, *entonces* pregunta antes de decidir.

---

## 5. Cambios en las tareas técnicas

| PBI | Marca | Cambio |
|---|---|---|
| PBI-01, PBI-02 | ✏️ | Pasan a Andrés. 24 tablas en lugar de las 13 que pedía PBI-01 (el diagrama `kinesia_diagrama.pdf` tenía 14) |
| PBI-03, PBI-04 | ✏️ | Roles por colegio; Vitest |
| PBI-05 | ✏️ | Registro sin rol |
| PBI-06 | ✅ | Entregada |
| PBI-07 | ✏️ | Falta distinguir mano izquierda y derecha |
| PBI-08 | ✏️ | Slugs oficiales y orden de frases en LSC |
| PBI-09, PBI-10 | ✏️ | Activación por enlace y solicitudes con aprobación |
| PBI-11 | 🔁 | Backblaze y carga desde la aplicación; pasa a Andrés |
| PBI-12, PBI-15 | ✏️ | Requieren el contrato v2 |
| PBI-13, PBI-14 | ✏️ | Puntaje en el servidor; tareas |
| PBI-16 | ✏️ | Recorrido nuevo |
| PBI-17 | ✏️ | Eliminación lógica y menores |
| PBI-18 | 🔁 | Amplify, Render, Neon y Backblaze |

## 6. Fuera del MVP

XP, rachas, vidas, medallas, ranking, notificaciones, chat, verificación de correo, verificación de la identidad del representante legal y anonimización de cuentas eliminadas. La pantalla "racha" que hoy muestra el frontend debe retirarse: cuenta días con actividad, no días seguidos.
