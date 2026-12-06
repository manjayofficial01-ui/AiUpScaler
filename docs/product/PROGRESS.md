# Progress — Lumina 4K

Checkpoint: 2026-12-06 · branch `chore/harness-harden` · base `29c392a` (main)

## Scope of this pass

Mode: **harness + harden** (user-approved default). Allowed writes: whole workspace on a feature branch. No production deployment.

## Done (verified)

- Unit test harness: Node built-in runner + `scripts/register-alias.mjs` (no new dependencies); 41 tests over validate / resolution / http-guards / jobs.
- API smoke harness: `scripts/smoke-api.mjs` (18 checks, `--heavy` variant for the 413 path).
- `npm run verify` gate: typecheck → tests → build.
- Hardening pass over request validation, body size, job registry, provider URL handling, result proxy, PATCH ownership — see `VALIDATION.md`.
- Two real bugs found and fixed: planner clamp overshoot (40 MP cap exceeded) and render stall in hidden tabs (`rAF` paused).
- E2E journey verified in the preview browser (sample → 4K render → compare → DONE badge).

## Next reversible action

`git checkout main && git merge chore/harness-harden` (single clean commit on top of `29c392a`; rollback = `git reset --hard 29c392a`).

## Candidate next steps (planned, not started)

- Remote provider live tests with real credentials (Replicate/Fal/local contract).
- Browser-level export/ZIP test with download capture.
- ESLint config (build currently relies on Next's built-in lint only).
- Accessibility pass on inspector/viewport keyboard flows.

## Environment notes

- Server runtime for verification: `next start` on port 3000, log `.dev-server.log`, pid `.dev-server.pid` (gitignored).
- Node v25.8.1 — tests use `--experimental-transform-types`; on Node LTS, swap to a TS loader or compile step.
