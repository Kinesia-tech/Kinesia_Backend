# Kinesia API

Backend principal de Kinesia, en NestJS y PostgreSQL. Las reglas para construirlo están en [`INSTRUCTIONS.md`](INSTRUCTIONS.md), y el contrato para el frontend, en [`docs/FRONTEND_INTEGRATION.md`](docs/FRONTEND_INTEGRATION.md).

## Levantar el proyecto en local

Necesitas **Node.js 22** (22.12 o posterior) y **Docker** encendido. Ejecuta todo dentro de `api/`:

1. Crea tu archivo de variables, solo la primera vez. Si ya tienes un `.env`, no lo reemplaces: agrega lo que falte.

   ```bash
   cp .env.example .env
   ```

2. Instala las dependencias y enciende la base de datos (PostgreSQL 16, puerto 5433):

   ```bash
   npm ci
   docker compose up -d --wait
   ```

3. Crea las tablas y los datos iniciales: el administrador, los textos legales y el catálogo (niveles, categorías y el abecedario en borrador).

   ```bash
   npm run migration:run
   npm run seed
   ```

4. Inicia la API:

   ```bash
   npm run start:dev
   ```

Los valores de `.env.example` alcanzan para empezar. Solo las fotos, los logos y los videos necesitan las variables `STORAGE_*` reales de Backblaze: pídelas al encargado del backend y escríbelas **solo** en tu `.env`. Los correos no se envían: su texto y sus enlaces aparecen en la terminal.

Al traer cambios de otra etapa, repite `npm ci`, `npm run migration:run` y `npm run seed`.

## Enlaces locales

| Qué | Dirección |
|---|---|
| API | `http://localhost:3000/api/v1` |
| Estado de la API | <http://localhost:3000/api/v1/health> |
| Swagger | <http://localhost:3000/api/docs> |

## Acceso de administrador (solo local)

| Correo | Contraseña |
|---|---|
| `admin@kinesia.local` | `KinesiaLocal2026` |

Lo crea `npm run seed`, con `ADMIN_EMAIL` y `ADMIN_PASSWORD` de tu `.env`. Para usar Swagger, inicia sesión en `POST /auth/login`, copia el `accessToken` y pégalo en **Authorize**.

**Estas credenciales son públicas y sirven solo para desarrollo.** El seed rechaza esa contraseña en producción, que usa otras, definidas en la etapa 12.

Si el administrador ya existe, el seed no cambia su contraseña.

## Cargar videos por lotes

`npm run content:import` carga una carpeta de MP4 a partir de un CSV. Todo queda en **borrador**: alguien debe revisar cada seña y publicarla desde la administración.

1. Pon los videos en una carpeta, sin subcarpetas. Git ignora `api/content-import/`, así que puedes usar esa. Cada video: MP4, máximo 10 MB; se recomienda menos de 1,5 MB.
2. Copia [`docs/content-import.example.csv`](docs/content-import.example.csv) y complétalo. En Excel, guárdalo como **CSV UTF-8**; si no, se dañan las tildes y la Ñ.

   | Columna | Qué escribir |
   |---|---|
   | `archivo` | Nombre del video. Puede llevar guion bajo: `buenos_dias.mp4` |
   | `texto` | Lo que verá la persona: `Buenos días`. De aquí sale el identificador (`buenos-dias`; `Ñ` es `letra-enie`) |
   | `tipo` | `LETRA`, `NUMERO`, `PALABRA` o `FRASE` |
   | `categoria` | Una que ya exista: Abecedario, Números, Saludos, Lugares, Comida, Familia, Frases u otra creada en la administración |
   | `movimiento` | `ESTATICO`, `DINAMICO` o vacío si nadie lo ha confirmado (queda estático) |

3. **Prueba primero.** Sin `apply` solo muestra qué haría, fila por fila, y no cambia nada:

   ```bash
   npm run content:import -- content-import content-import/contenido.csv
   ```

4. Si todo está bien, agrega `apply`:

   ```bash
   npm run content:import -- content-import content-import/contenido.csv apply
   ```

Usa la base y el bucket de tu `.env`, y necesita el seed `catalog`. **Antes de ejecutarlo contra el bucket real, consulta al encargado del backend.**

- Las filas con errores se informan y no detienen a las demás. Corrígelas y repite el comando.
- Se puede repetir: no duplica, y solo cambia los borradores cuyo video o movimiento sea distinto.
- Nunca toca lo publicado ni lo archivado.
- A una frase hay que indicarle después sus señas, en el orden de la LSC.
- Dos textos que dan el mismo identificador, como `Papa` y `Papá`, no se pueden importar ambos: crea el segundo desde la administración con otro `slug`.

`npm run content:check` revisa que los archivos de todo lo publicado existan en el bucket. Solo lee.

## Pruebas

```bash
npm run lint && npm run typecheck
npm run test:cov    # unitarias y de arquitectura
npm run test:e2e    # integración y e2e, con la base encendida
```
