# Kinesia API (NestJS)

Before any work in `api/`, read these files in order:

1. `INSTRUCTIONS.md`: rules, stack, conventions and permissions.
2. `STAGES.md`: build order and the closing criteria of each stage.
3. `docs/DECISIONS.md`: decisions taken and open items.

Then read the `docs/` file the current stage cites.

Key rules:

- Work one stage at a time, on its own branch. Never commit to `develop` or `main`.
- Do not modify the Python code at the repository root (`app/`, `tests/`, `Dockerfile`, `requirements*.txt`, `pyproject.toml`, `.github/workflows/ci.yml`, `cd.yml`).
- If two documents contradict each other, or a decision is pending, stop and ask the backend owner.
- Never read or print `.env` values; use `.env.example`.
- Report only real command results.

Common commands (run inside `api/`):

```bash
cp .env.example .env        # first time only
docker compose up -d        # PostgreSQL 16 on host port 5433
npm run start:dev           # http://localhost:3000/api/v1/health, Swagger at /api/docs
npm run format:check
npm run lint                # includes the layer boundaries (DEC-40)
npm run typecheck
npm test                    # unit and architecture tests
npm run test:cov            # fails under 90 % in domain and application
npm run test:e2e            # integration and e2e, needs PostgreSQL
npm run build
npm run migration:generate -- <Name>
npm run migration:run
npm run migration:revert
npm run storage:check       # real bucket: ask the backend owner first
npm run storage:cors        # real bucket: ask the backend owner first
npm run content:check       # real bucket, only reads: ask the backend owner first
npm run content:import      # real bucket: ask the backend owner first; steps in README.md
npm run seed                # admin, legal and catalog; one of them: npm run seed -- legal
```
