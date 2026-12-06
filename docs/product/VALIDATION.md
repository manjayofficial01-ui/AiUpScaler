# Validation — harness + harden pass (branch `chore/harness-harden`)

Baseline revision: `29c392a` (main). Candidate: working tree of `chore/harness-harden` at the commit noted in PROGRESS.md. All claims below are observed unless marked derived.

## Commands

| Gate | Command | Result |
|---|---|---|
| Types | `npm run typecheck` | pass (exit 0) |
| Unit tests | `npm test` (Node test runner, 41 tests) | 41 pass / 0 fail |
| Build | `npm run build` (Next 15.5.29) | pass, 5/5 pages |
| Combined | `npm run verify` | pass (exit 0) |
| API contract | `npm run smoke` + `--heavy` against `next start` | 18 pass / 0 fail (incl. 413 oversize) |
| E2E journey | preview browser: sample → POST /api/upscale → on-device render → PATCH → split-curtain compare | verified: filmstrip DONE at 3840×2560, render 1.9s |

## Defects found and fixed (evidence-based)

1. **Planner clamp overshoot (bug, observed):** `planResolution` rounded *up* to even after clamping, producing outputs like 7304×5478 = 40,011,312 px > the 40 MP cap. Server then rejected (400) plans it had itself generated. Fixed with `toEvenFloor` + post-clamp edge re-check; regression test sweeps 5 modes × 6 sources × 4 custom targets.
2. **Render stall in hidden tabs (bug, observed):** `nextFrame()` relied solely on `requestAnimationFrame`, which Chromium pauses for hidden tabs; the 4K pipeline hung at 6% indefinitely in a background tab (and would hang for users who switch tabs mid-job). Fixed: falls back to a 16 ms timer when `document.hidden`. Re-verified E2E in a hidden preview tab — completed in 1.9 s.
3. **PATCH could rewrite remote/finished jobs (hardened):** now 409 for non-client jobs and terminal states; client PATCH calls gated on `job.mode === "client"`.

## Hardening added (verified by unit tests and/or smoke)

- `readJsonBody`: hard request-byte ceiling, length-header pre-check + streamed byte count → 413 (smoke `--heavy`).
- Upload validation: strict `data:image/*;base64` format check, 25 MB decoded-size cap → 400/413; data-URL MIME is authoritative and must be in the allowed set.
- Preset allowlist (was pass-through of arbitrary client strings); mime allowlist for the declared source type.
- Crop rect clamped to remain inside the frame (`x + w ≤ 1`).
- Job registry: `MAX_ACTIVE_JOBS` (429 + retry-after) and `MAX_JOBS` with finished-job eviction — bounded memory.
- Provider results: `safeResultUrl` (http(s) or base64 image data URL only) on every URL stored or streamed; result proxy re-validates content type, sets `nosniff`, re-checks redirect targets; sync-result jobs now store upstream server-side and hand the browser the proxy path (previously the raw provider URL reached the envelope).
- Fal queue URLs restricted to `*.fal.run` (polled with the API key attached); local inference status URLs restricted to the configured endpoint's origin.
- Replicate prediction ids URL-encoded in poll/cancel paths.

## Known limits / not verified

- Remote providers (Replicate/Fal/local) are unit-checked for URL guards only; live remote round-trips are **unknown** (no credentials in this environment).
- Export/download and ZIP flow verified by code review + prior artifact only; automated browser download capture was not exercised (observed limit of this environment).
- `--experimental-transform-types` (Node 25) backs the zero-config test runner; Node LTS (< 22.6) would need a loader alternative.
- This review is a self cold-pass, **non-independent** (same author, same session).
