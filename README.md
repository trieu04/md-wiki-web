# md-wiki-web

Web rebuild of md-wiki (a separate repository) as a self-managed, reviewed Markdown wiki: **submit → reviewer agent reviews → publish exactly what was approved (automatically) → escalate to the page's authors when needed → trace and correct**. Each section carries a credibility label derived from evidence, not from votes or links.

The UI is wiki first: employees mostly come to read, so home, search and pages show each section's label and let readers check a source, say they used it, or report a problem. Review tools live in a separate Workspace for page authors and the owner. Mockups: [UI v4 canvas](https://claude.ai/artifact/Lxw6KDBmXBFPYTZRX7DzBh); the frames in `design/v4/` are the source of truth.

| Part                 | Stack                                             | Role                                                                                                         |
| -------------------- | ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `apps/web`           | React 19, Vite, TanStack Router/Query, Tailwind 4 | User interaction                                                                                             |
| `apps/api`           | NestJS 11, Prisma (Postgres 17), BullMQ (Redis 7) | All state, review, publication, credibility labels; the only wiki writer                                     |
| `packages/domain`    | Pure TypeScript                                   | Business rules shared by API and web (no I/O)                                                                |
| `packages/contracts` | Generated                                         | OpenAPI types + client (`openapi.json`), job JSON schemas (`jobs/`)                                          |
| `services/worker`    | Python 3.12, uv                                   | AI work: quality check, reviewer agent, retraction check, copy/relation candidates, shadow credibility score |
| Storage              | Local folder adapter                              | Markdown files on disk (`WIKI_ROOT`)                                                                         |

**Status:** phases 0–10 implemented and gated ([docs/history/progress.md](docs/history/progress.md)); ready for the pilot. Open follow-ups are listed at the end of the Phase 10 report in progress.md and in [docs/history/handover-cleanup.md](docs/history/handover-cleanup.md).

## Documentation

- [System logic](docs/system-logic.md) — binding contract: rules, DTOs, error codes, data flow
- [Design system](docs/design-system.md) — binding: tokens, components, frame index, what is not designed
- [Architecture](docs/architecture.md) · [UI/UX design](docs/ux.md) · [Plan](docs/history/plan.md) · [Implementation plan](docs/implementation-plan.md)
- [API overview](docs/api.md) · [Operations](docs/operations.md) (run, production checklist, backup/restore) · [Security review](docs/security.md)
- [AGENTS.md](AGENTS.md) — rules for coding agents working in this repo
- Agent skill: [skills/wiki-knowledge-workflow](skills/wiki-knowledge-workflow/SKILL.md)

## Prerequisites

- Node.js ≥ 22.12 (`.nvmrc`: 22) and pnpm ≥ 12 (`packageManager` in package.json)
- [uv](https://docs.astral.sh/uv/) for the Python 3.12 worker
- Docker with Compose for Postgres 17 + Redis 7 (`infra/docker-compose.yml`)
- GNU make, Python 3 (for `tools/dev.py`)

## Setup

```sh
cp .env.example .env              # then edit secrets (see Configuration)
pnpm install                      # also runs `prisma generate` for the API
(cd services/worker && uv sync)
make up                           # Postgres + Redis
pnpm --filter @md-wiki/api exec prisma migrate deploy
pnpm build
```

**Docker engine:** the Makefile defaults to a remote Docker engine over SSH (`MW_DOCKER_HOST=ssh://fd`, decision D-23) and opens an SSH tunnel to `localhost:5432/6379`. To use a local Docker engine instead, set it empty: `make up MW_DOCKER_HOST=` (or `export MW_DOCKER_HOST=`). CI does this.

## Configuration

All processes read `.env` at the repo root (never commit it). `.env.example` lists every key; the API validates its configuration at boot and stops naming the bad key.

| Variable                                                               | Used by            | Meaning                                                                                                                                               |
| ---------------------------------------------------------------------- | ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| `DATABASE_URL`                                                         | API                | Postgres URL; `?schema=` selects the app schema (default `public`)                                                                                    |
| `REDIS_URL`                                                            | API, worker        | BullMQ queues and events                                                                                                                              |
| `API_HOST` / `API_PORT`                                                | API, web dev proxy | public listener (`/api/v1`, `/mcp`)                                                                                                                   |
| `INTERNAL_HOST` / `INTERNAL_PORT`                                      | API                | internal listener for the worker; keep on loopback / private network, never publish                                                                   |
| `INTERNAL_API_URL`                                                     | worker             | URL of the internal listener (`…/internal/v1`)                                                                                                        |
| `SERVICE_TOKEN`                                                        | API, worker        | shared worker ↔ API secret; in production 32+ random chars (`openssl rand -hex 32`)                                                                   |
| `OWNER_EMAIL` / `OWNER_PASSWORD`                                       | API                | owner account seeded at boot; production refuses the example password                                                                                 |
| `WIKI_ROOT`                                                            | API                | wiki folder (dev: `./wiki-sample`)                                                                                                                    |
| `AUTO_PUBLISH`                                                         | API                | publish approved proposals automatically                                                                                                              |
| `WEB_HOST` / `WEB_PORT`                                                | web dev server     | Vite dev server address                                                                                                                               |
| `WIKI_NAME` / `WIKI_DESCRIPTION`                                       | API                | shown in the UI                                                                                                                                       |
| `QUALITY_RULES_PATH`                                                   | API                | quality-check rules file, relative to the repo root (`rules/quality.md`)                                                                              |
| `REVIEWER_AGENT_EMAIL` / `REVIEWER_AGENT_TOKEN`                        | API, worker        | reviewer-agent account and its token (`mwt_<8>_<32>`); empty token = the owner reviews everything                                                     |
| `ANTHROPIC_API_KEY`, `OPENAI_COMPAT_BASE_URL`, `OPENAI_COMPAT_API_KEY` | worker             | model provider credentials                                                                                                                            |
| `AI_DEFAULT__*`, `AI_JOBS__<KIND>__*`                                  | API, worker        | model settings (`PROVIDER`, `MODEL`, `MAX_TOKENS`, `TIMEOUT_S`, `MAX_ATTEMPTS`, worker also `TEMPERATURE`); default `anthropic` / `claude-sonnet-5-5` |
| `NODE_ENV`                                                             | API                | `production` enables the production secret checks                                                                                                     |
| `MAIL_TRANSPORT`, `CREDIBILITY_RETENTION_DAYS`                         | API                | optional; see `apps/api/src/config/env.ts` for defaults                                                                                               |

## Running

| What                       | Command                                                                                                              |
| -------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Everything for development | `make dev` — `make up`, then `tools/dev.py` starts API, web and worker with `.env` (Ctrl-C stops all)                |
| API only (watch)           | `pnpm --filter @md-wiki/api dev` with `.env` loaded (`set -a; . ./.env; set +a`); runs `prisma migrate deploy` first |
| API (built)                | `node apps/api/dist/main.js`                                                                                         |
| Web only (Vite)            | `pnpm --filter @md-wiki/web dev` — http://127.0.0.1:5173, proxies `/api/v1` to `API_PORT`                            |
| Worker                     | `uv run --directory services/worker -- python -m mdwiki_worker`                                                      |
| Demo data                  | `node tools/demo/seed.mjs …` — see [tools/demo/README.md](tools/demo/README.md)                                      |

At boot the API seeds the owner and reviewer agent, reindexes the wiki folder, runs publish recovery and re-dispatches queued jobs. Health: `GET /api/v1/health` (`db`, `redis`, `storage`). Production deployment: [docs/operations.md](docs/operations.md).

## Commands and tests

| Command                                                        | What                                                                                                                                                           |
| -------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm build`                                                   | build all packages (turbo)                                                                                                                                     |
| `pnpm lint` / `pnpm typecheck` / `pnpm format`                 | ESLint, `tsc`, Prettier                                                                                                                                        |
| `pnpm check`                                                   | lint + typecheck + unit and integration tests. **API integration tests need Postgres and Redis** (`make up` + migrations); without them 14 API test files fail |
| `cd services/worker && uv run pytest`                          | worker tests (also `uv run ruff check .` and `uv run mypy src`)                                                                                                |
| `make check`                                                   | `pnpm check` + tooling tests + worker ruff/mypy/pytest (what CI runs)                                                                                          |
| `pnpm contracts:gen` / `pnpm contracts:check`                  | regenerate `packages/contracts` from the API DTOs and job schemas / fail on drift                                                                              |
| `pnpm e2e`                                                     | Playwright flows against a throwaway stack (below)                                                                                                             |
| `pnpm a11y`                                                    | axe WCAG 2.1 AA + keyboard checks on every screen of the fixture build                                                                                         |
| `pnpm design:shots` / `pnpm visual:shots`                      | render design-frame references / screenshot the app for pixel comparison (`tests/visual/README.md`)                                                            |
| `make backup` / `make restore FROM=…` / `make rehearse-backup` | backup and restore ([docs/operations.md](docs/operations.md))                                                                                                  |

CI (`.github/workflows/ci.yml`) runs build, migrations, `pnpm check`, `contracts:check`, worker ruff/mypy/pytest and the tooling tests against Postgres and Redis service containers.

### End-to-end tests (Playwright)

`pnpm e2e` runs the reader flow against a live, throwaway stack. It needs the dev Postgres and
Redis (`make up`) and the `DATABASE_URL`/`REDIS_URL` from `.env`; nothing in the developer schema or
in `wiki-sample/` is touched. `tests/e2e/run.mjs`:

1. builds `@md-wiki/api` and `@md-wiki/web` (skip with `E2E_SKIP_BUILD=1` when they are fresh);
2. runs `prisma migrate deploy` into a new schema `e2e_<uuid>` and copies `wiki-sample/` to a temp dir;
3. starts the built API on free loopback ports with a generated owner password (the owner is seeded
   on boot), then creates a reader account through `POST /api/v1/admin/users`;
4. serves the production web build with `vite preview`, which proxies `/api/v1` to that API;
5. runs `playwright test -c tests/e2e/playwright.config.mjs` (extra arguments are passed through, e.g.
   `pnpm e2e --headed`), then stops both servers, drops the schema and deletes the temp wiki.

Specs live in `tests/e2e/*.spec.mjs`. `E2E_VERBOSE=1` streams the API and preview logs; traces of failed
tests go to `.cache/test-results/e2e/`.

## Repository layout

| Path                                    | What                                                                                                                                                                            |
| --------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `apps/api`                              | NestJS API; `prisma/` schema and migrations, `src/<feature>/`, `test/`                                                                                                          |
| `apps/web`                              | React app; `src/features/<x>/` (`model.ts` holds data shaping, with tests), `src/ui/` components, `src/dev/fixtures/` MSW fixtures for the `visual` build                       |
| `packages/domain`, `packages/contracts` | shared rules; generated contracts (edit the DTOs / job schemas, then `pnpm contracts:gen`)                                                                                      |
| `services/worker`                       | Python worker (`src/mdwiki_worker`, `tests/`)                                                                                                                                   |
| `design/v4`                             | UI frames (source of truth); `design/runtime` renderer support                                                                                                                  |
| `docs/`                                 | binding specs, operations, research (`research/`, incl. the E8 harness in `research/e8`); build history in `history/` (plan, progress, task specs, agent orchestration scripts) |
| `rules/quality.md`                      | quality-check rules read by the API/worker                                                                                                                                      |
| `wiki-sample/`                          | small wiki used in development and tests                                                                                                                                        |
| `infra/`                                | docker-compose for Postgres + Redis                                                                                                                                             |
| `tools/`                                | dev launcher, backup/restore, design-frame reference renderer, demo seed                                                                                                        |
| `tests/`                                | e2e (Playwright specs and runner), a11y audit, visual screenshot comparison, pytest for the dev launcher and Makefile                                                           |
