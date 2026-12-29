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

3. Crea las tablas y los datos iniciales: el administrador y los textos legales.

   ```bash
   npm run migration:run
   npm run seed
   ```

4. Inicia la API:

   ```bash
   npm run start:dev
   ```

Los valores de `.env.example` alcanzan para empezar. Solo las fotos y los logos necesitan las variables `STORAGE_*` reales de Backblaze: pídelas al encargado del backend y escríbelas **solo** en tu `.env`. Los correos no se envían: su texto y sus enlaces aparecen en la terminal.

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

## Pruebas

```bash
npm run lint && npm run typecheck
npm run test:cov    # unitarias y de arquitectura
npm run test:e2e    # integración y e2e, con la base encendida
```
