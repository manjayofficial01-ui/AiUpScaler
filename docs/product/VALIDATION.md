# Validation — harness + harden pass (branch `chore/harness-harden`, carried into `feat/ai-providers-mcp`)

Baseline revision: `29c392a` (main). Candidate: working tree of the feature branch. All claims below are observed unless marked derived.

## Commands

| Gate | Command | Result |
|---|---|---|
| Types | `npm run typecheck` | pass (exit 0) |
| Unit tests | `npm test` (Node test runner, 52 tests) | 52 pass / 0 fail |
| Build | `npm run build` (Next 15.5.29) | pass, 5/5 pages |
| Combined | `npm run verify` | pass (exit 0) |
| API contract | `npm run smoke` + `--heavy` against `next start` | 18 pass / 0 fail (incl. 413 oversize) |
| AI provider E2E | `npm run smoke:ai` (mock OpenAI server, offline) | 8 pass / 0 fail |
| MCP protocol | stdio probe: initialize / tools/list / tools/call | verified: 6 tools listed, status + configure round-trips |
| E2E journey (demo) | preview browser: sample → job → render → compare | verified earlier pass: DONE at 3840×2560, render 1.9s |
| E2E journey (UI) | preview browser with AI panel rendered | panel renders all 9 presets + controls; error toast path verified against a dead endpoint |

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

## UI/UX accessibility pass (v1.1.0, audit fixes)

Follow-up to the 2026-12-06 audit (same day). All fixes re-verified with the same probes:

| Finding | Fix | Verification |
|---|---|---|
| zinc-600 micro-labels 2.47–2.60:1 | token override → `#7b7b84` | `measured`: 4.56:1 worst-case on ink-850; live computed color confirmed |
| zinc-500 hints 4.16:1 | token override → `#82828b` | `measured`: 5.02:1 worst-case |
| Export CTA clipped at 320px (38/101 visible) | icon-only Export + label below 640px; batch-name block + 4K chip hidden below 380px | `measured`: iframe probe — zero clipped interactive elements at 320/390/768 |
| AI checkbox 14×14 (SC 2.5.8) | 24×24 with aria-label | `measured`: DOM rect 24px |
| Slider focus ring ~1.9:1 | alpha 0.22 → 0.55 | `inferred` from blend math; full accent passes 3.76:1 |
| WCAG 2.1.4 single-char shortcuts | ToolRail toggle (aria-pressed), keyboard guard bypasses when disabled; ⌘E (modified) always available | `measured`: toggle present in loaded state; guard is code-level |
| No `<main>` landmark; close button 24×24; unlabeled filter input | `<main>` wrapper; 28px close; aria-label added | `measured` |
| Input/panel borders 1.3–1.6:1 | **Deliberate exception, documented**: raising borders to 3:1 on near-black surfaces would require ~#6f6f6f borders. Fields are identified by persistent labels (SC 3.3.2 pattern) + passing focus indicator; borders are decorative. Revisit if a field ever loses its visible label. | rationale recorded |

`npm run verify` green after changes (52 tests + typecheck + build).

## Known limits / not verified

- Live hosted AI calls (OpenRouter/OpenAI/Gemini with a real key) were **not** exercised: that would spend the user's credits without explicit authorization. All AI behavior is verified against a local mock of the OpenAI protocol (`npm run smoke:ai`).
- Remote providers (Replicate/Fal/local) are unit-checked for URL guards only; live remote round-trips are **unknown** (no credentials in this environment).
- Export/download and ZIP flow verified by code review + prior artifact only; automated browser download capture was not exercised (observed limit of this environment).
- `--experimental-transform-types` (Node 25) backs the zero-config test runner; Node LTS (< 22.6) would need a loader alternative.
- This review is a self cold-pass, **non-independent** (same author, same session).

## AI provider + MCP pass (feat/ai-providers-mcp)

- OpenAI-compatible provider (`openai-compat`) is the auto-default when configured: runtime config (browser AI panel / MCP) wins over `OPENAI_*` env, which wins over nothing (demo).
- Smart context analyzed via vision chat; suggestion JSON is server-side clamped (numbers, enums, prompt length) before reaching the store.
- MCP server (stdio, zero deps): 6 tools; fixed an exit-before-drain bug where in-flight tool calls were killed when stdin closed (found by probe, observed: only initialize responded).
- Security: API keys masked in every response, raw key never serialized (unit-asserted); runtime keys live in process memory only; blank-key re-save keeps the stored secret for the same endpoint.
- provider pinned `provider: "ondevice"` for on-device checks — auto resolution legitimately prefers a configured AI provider (observed on this machine, which carries real `OPENAI_*` env vars).

## Custom OpenAI-compatible preset (v1.2.0)

- `custom` preset added: any OpenAI-compatible endpoint via user-supplied base URL; hosted
  custom endpoints require a key, local ones do not (same rule as other presets).
- Missing base URL on custom = explicit AiConfigError (no silent fallback to OpenAI).
- `verified`: 53/53 unit tests (new custom-preset cases: hosted key required, local keyless,
  missing URL error); `npm run smoke:ai` 8/8; UI flow verified in production build — Custom
  preset renders, config saved at runtime with custom base URL + model ids, key masked.
- MCP `configure_ai` accepts `preset: "custom"` (docs string updated).
