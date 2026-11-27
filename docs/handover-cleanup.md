# Handover cleanup (2026-11-27)

Behaviour-preserving cleanup before handing the repo to another team. No public API, DTO, error
code, migration, generated contract or design frame was changed; `pnpm contracts:check` passes.

## Baseline (before any change, on 6bb94c0)

| Check | Result |
| --- | --- |
| `pnpm install` | up to date |
| `pnpm lint`, `pnpm typecheck` | pass, 0 warnings |
| `pnpm build` | pass (one Vite warning: web chunk > 500 kB) |
| `pnpm test` (turbo) | domain 348, contracts 2, web 419 pass; **API: 14 of 22 test files fail, 3 tests fail, 181 skipped** |
| root `node --test tools/...` | 28 pass |
| `pnpm contracts:check` | pass |
| worker `uv run pytest` / `ruff` / `mypy src` | 142 pass / clean / clean |
| tooling `pytest ../../tools/tests` | 23 pass |

**Known pre-existing failure:** the API integration tests (`*.integration.test.ts`, `app.test.ts`,
two health tests in `http.test.ts`) need Postgres and Redis on `localhost:5432/6379`. Neither was
running in the cleanup environment (`make up` uses an SSH tunnel to a remote Docker engine, which
was out of scope), so `pnpm check` exits 1 at the API test step. Every commit below was verified
to produce exactly the same set of failing tests as the baseline, with all other checks passing.
Run `make up` and `prisma migrate deploy` to get a green `pnpm check`, as CI does.

## What changed, per area

### apps/web — dead code (a46e6bb)

Leftovers of features removed from the UI in dad224d (page feedback, *Useful* attestation):

- `features/trust/model.ts`: removed `usefulInput`, `activeUseful`, `FeedbackAnswer`,
  `FEEDBACK_ANSWERS`, `feedbackQuestion` (no caller outside their own tests).
- `features/trust/queries.ts`: removed `usePageFeedback` (no caller).
- `features/inbox/model.ts`: removed `inboxNavCount` (no caller, no test).
- `test/phase9-models.test.ts`: removed the tests of those helpers; file formatted.

### Formatting (74e5d18)

`pnpm format` scope was limited to source files that were clearly unformatted: 57 files in
`apps/api`, `apps/web`, `packages/domain` plus `tools/demo/seed.mjs` and `tools/visual/p5.mjs`.
Prettier only. Not formatted on purpose: generated `packages/contracts/**` (would break
`contracts:check`), `experiments/`, Markdown data (`tools/demo/pages`, `skills/`), `.claude/`.

### Repo hygiene (bedf347)

`.gitignore` extended (no entry dropped) with `.DS_Store`, `.pytest_cache/`, `.mypy_cache/`,
`.ruff_cache/`. Nothing junk was tracked (`git ls-files -ci --exclude-standard` is empty; no
tracked `.DS_Store`, `test-results`, caches or build output), so no `git rm --cached` was needed.

### Docs (cdca57d, this file)

README rewritten for handover: prerequisites, setup, the remote-Docker default and how to use a
local engine, every env var from `.env.example` plus the optional ones the API/worker read,
how to run API / web / worker separately, all commands and tests, CI, repository layout. The
relative link to the sibling `../md-wiki` repo (outside this repo) became plain text.
A link check over all tracked Markdown (excluding wiki data) found no broken relative links.
Binding docs (`system-logic.md`, `design-system.md`) were not touched.

### Dependencies

Every dependency in the four `package.json` files, the root `package.json` and
`services/worker/pyproject.toml` is used by source, tests, configs, scripts or `tools/`
(`@types/*`, `@swc/core`, `@testing-library/dom` are implicit/peer uses). Nothing removed.

### Lint, type, TODO, debug logging

- `pnpm lint` and `pnpm typecheck` had no warnings to fix; worker ruff and mypy clean.
- No `TODO`/`FIXME`/`XXX`/`HACK` in `apps/`, `packages/`, `services/`, `tools/`, `e2e/`.
- No `console.log`/`print` debug output; the only `console.*` calls are the intended CLI output
  of `packages/contracts/scripts/*.mjs`. No commented-out code blocks, no stale feature flags.
- Worker dead-code scan (vulture, confidence ≥ 60): only false positives (pydantic
  `model_config`, validators, test-used properties).

## Kept, but worth a look

| Item | Why it was kept |
| --- | --- |
| `apps/web/src/lib/session.ts` `useLogout` | No caller: **the web app has no logout control**. The API endpoint works (tested). Probably a missing UI piece rather than dead code. |
| `apps/web/src/features/trust/queries.ts` `peopleQueryOptions` (+ `queryKeys.people`) | No caller; the `/sections/{path}/{anchor}/people` endpoint still exists and the people rail may need it. |
| `apps/web/src/features/trust/model.ts` `trustMode` | Only used by tests; looks meant for parsing a drawer `?mode=` value. |
| `apps/web/src/dev/fixtures/credibility-handlers.ts` `POST /page-feedback` handler | Fixture for an endpoint the UI no longer calls; harmless. |
| `apps/api/src/agent/ports.ts` `RecordOnlyConfirmedErrors`, `NoCredibilitySignals`, `NoCheckItems`; `review/ports.ts` `NoListener` (`NoTriggers` is used by a test); `wiki/indexer/publication-lookup.ts` `NoPublications` | Null-object defaults of DI ports; unused since the real implementations landed, but they are cheap test seams. |
| `apps/api/src/credibility/credibility.dto.ts` `SectionParams` | Unused DTO class; DTOs are contract, so not removed. |
| `apiPlaceholder`, `contractsPlaceholder`, `domainPlaceholder` | Phase 0 scaffolding exports, used only by placeholder tests. |
| `packages/domain` exports used only by tests (`SPOT_CHECK_DEFAULT`, `REMINDER_DAYS_DEFAULT`, `EdgeKind`, `EntryKind`, `DisputeResolution`, `PROPOSAL_TABS`, `topicTab`, `scoreItems`, `SCORE_MODEL_VERSION`) | Public package API. |
| `services/worker/tests/test_anthropic_provider.py` imports `httpx2` | Not a declared dependency; it comes in transitively. Declare it in the dev group if that ever breaks. |
| `docs/handoff.md` | Stale agent handoff from Phase 3 (“P3-B in flight”, `main` at 611647b). Obsolete; consider deleting or marking historical. |
| `docs/tasks/`, `docs/implementation-plan.md`, `docs/progress.md`, `tools/orchestrate/` | Agent-orchestration history and tooling used to build the project; not needed to run it. |
| `experiments/e8/`, `docs/research/` | Research records; refer to files in the sibling md-wiki repo and to run records outside this repo. |
| `.claude/settings.local.json` | Untracked and only ignored by a global gitignore on the original machine; consider adding `.claude/settings.local.json` to `.gitignore`. |

## Remaining TODOs

No TODO/FIXME comments exist in code. Open follow-ups carried from the Phase 10 report
(docs/progress.md): rehearse backup/restore on a separate host before go-live; the production
web server must send `webSecurityHeaders` + HSTS; F-03 rail facts and the *Sources* list need an
endpoint (D-240); rate limits beyond login/reports only if abuse is observed.

## Suggested next steps for the receiving team

1. Get a green `pnpm check` locally: `make up MW_DOCKER_HOST=` (local Docker), then
   `pnpm --filter @md-wiki/api exec prisma migrate deploy`. Consider switching the Makefile
   default `MW_DOCKER_HOST` to the local engine; the SSH default is specific to the original host.
2. Decide on logout in the UI (`useLogout` is ready).
3. Remove or archive the orchestration material (`tools/orchestrate`, `docs/tasks`,
   `docs/handoff.md`) once its history is no longer needed.
4. Add a Prettier check to CI (`prettier --check`), since 59 files had drifted.
5. Split the web bundle (Vite warns about a > 500 kB chunk).
