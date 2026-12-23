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
docker compose up -d        # PostgreSQL 16
npm run start:dev
npm run lint
npm run typecheck
npm test                    # unit tests
npm run test:e2e            # needs PostgreSQL
npm run build
```
