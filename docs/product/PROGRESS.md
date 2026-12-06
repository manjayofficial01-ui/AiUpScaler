# Progress — Lumina 4K

Checkpoint: 2026-12-06 · branch `feat/ai-providers-mcp` (stacked on `chore/harness-harden`, base `29c392a`)

## Scope of current pass

Mode: **build** (user-requested): MCP server for IDE access + OpenAI-compatible AI provider as default, popular provider presets, auto model fetch, smart context.

## Done (verified)

- Prior pass: test harness (52 unit tests), API + AI smoke suites, `npm run verify` gate, hardening (see VALIDATION.md).
- OpenAI-compatible provider: presets for OpenAI, Gemini, OpenRouter, Groq, Together, Ollama, LM Studio, vLLM; base URL + API key runtime config (masked, memory-only); auto model fetch with 5-min cache; smart-context vision analyzer with server-side clamping; remote upscale via /images/edits (JSON + multipart fallback) with browser-side finalize to exact 4K.
- UI: AI provider section in the inspector (presets, base URL, key, model picker with Fetch, Smart context button, use-for-jobs toggle).
- MCP server `mcp/server.mjs` (stdio, zero dependencies): status, configure AI, list models, analyze, upscale (with save-to-disk), job status; verified over stdio.
- Routes: `/api/ai/config` (GET/PUT/DELETE), `/api/ai/models`, `/api/ai/analyze`; `provider` pass-through in job creation.

## Next reversible action

Merge `feat/ai-providers-mcp` (contains `chore/harness-harden`) into main; rollback = `git reset --hard 29c392a`.

## Candidate next steps (planned, not started)

- Live hosted provider verification with a real key (needs user authorization — spends credits).
- Persist runtime AI config optionally to a local file (currently memory-only, by design).
- Streaming progress for remote edits; queue-position display for batched remote jobs.
- ESLint config; browser download-capture test for export/ZIP.

## Environment notes

- Server runtime for verification: `next start` on port 3000, log `.dev-server.log`, pid `.dev-server.pid` (gitignored).
- Node v25.8.1 — tests use `--experimental-transform-types`; on Node LTS, swap to a TS loader or compile step.
