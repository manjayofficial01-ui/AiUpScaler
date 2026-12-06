# Competitive Gap Analysis — Ai_UpScaler v1.1.0 (2026-12-06)

> Decision this feeds: **"What should the next release of Ai_UpScaler be?"** — 30–60 day horizon.
> Evidence status markers used throughout: `verified` · `measured` · `observed` · `documented only` · `absent in tested scope` · `unknown` / `N/A`.
> Reach numbers carry **⚠️ estimate** — the app ships no telemetry (deliberate: no raw user data capture).

---

## 1. Executive summary

- **Threat level: Moderate.** Our closest free substitute (Upscayl) scores higher on core reconstruction quality and hardware distribution; the quality leader (Topaz Gigapixel) is now **subscription-only** ($149/yr, perpetual licenses discontinued Oct 2025 — `documented only`, [topazlabs docs](https://docs.topazlabs.com/topaz-gigapixel/tgai-vs-tg)) — which widens the "free / bring-your-own-model" lane we occupy.
- **Weighted scorecard:** Ai_UpScaler **3.05/5** · Upscayl 3.40 · Topaz Gigapixel 4.10 · Let's Enhance 3.25. We trail Upscayl by 0.35 and Topaz by 1.05.
- **Top 3 upgrade priorities:** (1) settings/recipe **persistence** across reloads (verified absent — single biggest daily friction for a studio), (2) **onboarding + help** surface (none exists; all three rivals have guided first-run), (3) an **image-quality benchmark harness** so "demo engine vs ESRGAN" claims become measured instead of assumed.
- **Strengths to protect:** exact-4K planning math with clamp guarantees (regression-tested), job hardening (413/caps/proxy guards), MCP/IDE integration (unique among all four products), zero-credential onboarding (demo engine works instantly — no rival offers this), works without a GPU.

---

## 2. Scope & methods

| Item | Value |
|---|---|
| Baseline | Ai_UpScaler v1.1.0, branch `feat/ai-providers-mcp` @ `1785f43` (`verified`) |
| Rivals | **Topaz Gigapixel** (primary threat, paid desktop) · **Upscayl** (free local substitute) · **Let's Enhance** (web service) |
| Platform/segment | Web (Next.js localhost-first) · novice→prosumer creators/photographers needing exact-4K print output |
| Methods | **Documentation & plan audit** (rivals: official docs/pricing/release notes — cannot establish hands-on usability) + **code/UI audit** (our app: `verified` via session artifacts, tests, browser walkthroughs) |
| Matched tasks | T1 first value (drop→4K preview) · T2 recurring job (batch 5 → consistent settings → 300 DPI) · T3 control depth (per-frame tuning) · T4 failure recovery (cancel/error/retry/expiry) · T5 export (formats, DPI, ZIP) |
| Excluded | Pricing-page copy critique; native install testing of rivals (no binaries runnable in this environment — marked `N/A`); mobile (app is desktop-web) |
| Prior version | Pre-hardening baseline `29c392a` compared as "own prior release" where the diff is known from this session's change log |

---

## 3. Evidence log (condensed; IDs cited by the scorecard)

| ID | Product | Source | Observation | Confidence |
|---|---|---|---|---|
| E01 | Ai_UpScaler | `npm run verify`, tests/jobs/validate, this session | 52 unit tests; planner clamp guarantees ≤8192px/40MP; registry caps; 413 body ceiling | high (`verified`) |
| E02 | Ai_UpScaler | Browser walkthrough (screenshots, this session) | Studio renders; sample→4K render 1.9s; split-curtain compare; filmstrip DONE badge; error-toast path verified | high (`observed`) |
| E03 | Ai_UpScaler | Code grep (this session) | No `localStorage`/persistence — settings lost on reload (`absent in tested scope`) | high |
| E04 | Ai_UpScaler | Code grep | No undo/history, no command palette, no help/onboarding, no i18n (`absent in tested scope`) | high |
| E05 | Ai_UpScaler | `Studio.tsx` keydown cases | Shortcuts: Space, +/−, 0/1/2/4, F/C/H, R, Ctrl+E; single-char keys not remappable/disableable (WCAG 2.1.4) | high (`verified`) |
| E06 | Ai_UpScaler | README + provider code | Demo engine = Lanczos-class resample + unsharp + synthetic detail; ESRGAN only via remote/local inference adapters | high (`verified`) |
| E07 | Upscayl | [GitHub README](https://github.com/upscayl/upscayl) | Requires Vulkan GPU; "won't work with most iGPUs or CPUs"; Real-ESRGAN; AGPL-3.0 | medium (`documented only`) |
| E08 | Upscayl | [v2.15 release](https://github.com/upscayl/upscayl/releases) | Multi-language, High Fidelity model, Lens Viewer, clipboard paste, onboarding dialog, usage stats | medium (`documented only`) |
| E09 | Upscayl | [Nanoflow 30-photo test](https://nanoflow.blog/guides/upscayl-free-photo-upscaler-vs-topaz-tested) | Garbles tiny text (35% words read vs 68% bicubic); waxy old portraits; legit on blocky low-quality sources; 51.7K stars (4 Nov 2026) | medium (`observed` third-party) |
| E10 | Upscayl | [EnhanceImageGuide review](https://enhanceimageguide.com/upscayl-review-2026/) | 200-photo test: upscaling 9.4, faces **6.2**, ease 9.6, value 10; no denoise, no RAW | medium (`observed` third-party) |
| E11 | Topaz | [TGAI vs TG doc](https://docs.topazlabs.com/topaz-gigapixel/tgai-vs-tg) | Perpetual discontinued; subscription-only; 1 machine (2 for legacy); monthly auth | medium (`documented only`) |
| E12 | Topaz | [Face Recovery doc](https://docs.topazlabs.com/topaz-gigapixel/enhancements/face-recovery) + [changelog](https://whatsnew.fyi/product/topaz-gigapixel/latest) | Face Recovery 3: any face size, per-face generative pass, dot-artifact fix; per-face time cost | medium (`documented only`) |
| E13 | Topaz | [Pricing page](https://www.topazlabs.com/topaz-gigapixel) + [Leapscope review](https://leapscopeai.com/tools/topaz-labs/) | $19/mo annual ($149/yr); $29/mo monthly; Pro $499/yr; revenue cap <$1M on lower tiers; weak-GPU batches crawl; 10–15 min complex images (Fast.io, third-party) | medium |
| E14 | Let's Enhance | [Pricing](https://letsenhance.io/pricing) + [API page](https://letsenhance.io/upscaler-api) | Free: 24MP input cap, 8MP output cap, watermark; $9/mo credits; API via Claid: 300 DPI automation, S3/GCS, webhooks, $59/1k credits | medium (`documented only`) |
| E15 | Ai_UpScaler | `VALIDATION.md` (session) | Hidden-tab render stall found+fixed; planner overshoot bug found+fixed — prior-version regression proof | high (`verified`) |

Review-count note: the 20–50-reviews-per-rival heuristic is **not met** — sentiment rests on 2–4 third-party tests per rival, each with disclosed methodology (E09/E10). Treated as leads with medium confidence, not measured outcomes.

---

## 4. Weighted 7-pillar scorecard (1–5 per app; every cell cited)

| Pillar | Weight | Ai_UpScaler | Upscayl | Topaz Gigapixel | Let's Enhance | Gap Δ (ours − best) | Primary evidence |
|---|:---:|:---:|:---:|:---:|:---:|:---:|---|
| 1. Core Functional Parity | 20% | 3 | 4 | 5 | 3 | −2.0 | Ours: exact-4K math, batch 24, 300 DPI, crops (E01/E02) but reconstruction is canvas-class, not ESRGAN (E06). Upscayl: models+16×+folder batch (E07). Topaz: deepest model set (E12) |
| 2. Cutting-Edge & Differentiators | 15% | **4** | 3 | 5 | 3 | −1.0 | Ours: OpenAI-compat providers, smart context, **MCP/IDE integration (unique across all four)** (E01/E02). Topaz: Face Recovery 3, Recover v2 (E12) |
| 3. Tools, Toolbars & Ergonomics | 15% | 3 | 4 | 4 | 3 | −1.0 | Ours: shortcuts, curtain compare, filmstrip, presets (E02); no command palette, no undo (E04). Upscayl: ease 9.6/10 (E10) |
| 4. Settings & Configuration | 10% | 2 | 3 | 4 | 2 | −2.0 | Ours: per-frame recipes, copy-to-all, AI config; **nothing persists across reload** (E03). Topaz: model+adjustment depth (E12/E13) |
| 5. UI/UX, Onboarding & Accessibility | 15% | 3 | 4 | 3 | 4 | −1.0 | Ours: all four UI states present (E02); no onboarding/help, no i18n, 2.1.4 gap (E04/E05). Upscayl: onboarding dialog + 9 languages (E08). Let's Enhance: guided web flow (E14). Topaz a11y: `unknown` |
| 6. Performance & Reliability | 15% | 3 | 3 | 4 | 3 | −1.0 | Ours: 4K/9.8MP in ~1.9s headless (`measured`, E02), hidden-tab safe, registry capped (E15); CPU-bound vs GPU natives. Upscayl: GPU-required (E07). Topaz: GPU-fast but 10–15 min weak-GPU (E13) |
| 7. Ecosystem & Extensibility | 10% | 3 | 2 | 3 | **5** | −2.0 | Ours: MCP + provider adapters + local inference contract (E01). Let's Enhance/Claid: full API, webhooks, S3/GCS (E14). Upscayl: custom models, no API (E07) |
| **Weighted total** | **100%** | **3.05** | **3.40** | **4.10** | **3.25** | | |

Contrast/WCAG spot-check for our app: tokens are design-system driven but no automated contrast audit has been run — `⚠️ estimate`, not scored. CWV field data: `N/A` (localhost app, no field traffic).

---

## 5. Gap register (maturity 0–4; targets set from user outcomes)

| ID | User job / criterion | Own | Best rival | Gap type | Severity | Evidence | Decision |
|---|---|:---:|:---:|---|---|---|---|
| G01 | T2: settings survive reload | **0** | 3 | configuration limitation | High | E03 | **Fix — Quick Win** |
| G02 | T1: first-run guidance | **0** | 3 (Upscayl onboarding, E08) | workflow friction | Medium | E04 | Fix — Quick Win |
| G03 | T3: undo destructive ops (clear batch, remove) | **0** | 2 | workflow friction | Medium | E04 | Fix — Quick Win |
| G04 | Reconstruction quality (ESRGAN-class local inference) | 1 (adapter exists, unverified live) | 5 | missing capability | High | E06, E07, E12 | Match via providers — Strategic Bet |
| G05 | Shortcut accessibility (WCAG 2.1.4) | 1 (shortcuts exist, not disableable) | `unknown` | accessibility barrier | Medium | E05 | Fix — release-gate candidate |
| G06 | Tiny-text fidelity | `unknown` (no benchmark) | E09 shows rivals also fail | missing capability | High | E09 | **Investigate** (benchmark first) |
| G07 | Persist AI provider config across restarts | 1 (runtime memory only) | n/a | configuration limitation | Low | E01 | Fix — Table Stakes |
| G08 | REST API + webhooks for automation | 1 (MCP only, HTTP exists undocumented) | 5 (Claid, E14) | strategic opportunity | Medium | E14 | Document + extend — Table Stakes |
| G09 | i18n | 0 | 3 (9 languages, E08) | strategic opportunity | Low | E04 | Conscious non-goal (v1.2) |
| G10 | Folder-based batch ingest | 1 (24-file picker/drop) | 3 (folder queue, E07) | workflow friction | Low | E07 | Backlog |
| G11 | RAW input | 0 | 3 (Topaz, `documented only`) | missing capability | Low for web segment | E10 | Conscious non-goal (browser decode limits) |
| G12 | Usage stats panel | 0 | 3 (Upscayl sidebar stats, E08) | Attractive | Low | E08 | Backlog |

**Strengths to protect** (with regression tests that already exist):

| Strength | Protect via |
|---|---|
| Exact-4K planner never exceeds 8192px/40MP | `resolution.test.ts` sweep (`verified`) |
| Zero-credential instant value (demo engine) | smoke-api `provider=demo` checks (`verified`) |
| Hidden-tab rendering | E2E walkthrough after fix; keep `document.hidden` timer path covered |
| Job hardening (413, caps, proxy guards) | `http-guards.test.ts`, smoke `--heavy` (`verified`) |
| MCP/IDE integration | stdio probe script should be added as a regression step — **gap in test coverage** |

---

## 6. Patterns to adopt (3) & anti-patterns to avoid (3)

**Adopt:**
1. **First-run dialog that configures before use** (Upscayl v2.15, E08) — maps directly onto our AI-provider panel: guide base-URL/key setup or explicit demo choice.
2. **Usage stats surface** (Upscayl, E08) — local-only counters (images upscaled, avg time) reinforce value without telemetry.
3. **Automation entry point with documented API** (Let's Enhance/Claid, E14) — we already have the HTTP surface; publishing it + webhooks is cheaper than building one.

**Avoid:**
1. **Subscription-only pivot** (Topaz, E11/E13) — community backlash is documented; our free/local lane is the moat.
2. **GPU-or-nothing requirement** (Upscayl, E07) — iGPU/CPU users are excluded; our browser pipeline runs anywhere (protect this, don't regress to mandatory local inference).
3. **Dense expert-first UI** (Topaz reviews via E13, "complex images take 10–15 min") — keep progressive disclosure; don't surface every model knob in the default inspector.

---

## 7. Cutting-edge radar (last ~6 months)

- Topaz: Face Recovery 3 (any face size, per-face generative pass), Recover v2 "500% faster", cloud+local hybrid (E12/E13) — `documented only`.
- Upscayl: High Fidelity model, Lens Viewer, i18n, clipboard ingest (E08, Dec release) — `documented only`.
- Let's Enhance/Claid: workflow chaining (one credit for combined ops), enterprise S3/GCS direct processing (E14) — `documented only`.
- Hiring/roadmap signals: `unknown` (no public signals collected).

---

## 8. Prioritized roadmap

**Lane A — release gates (bypass RICE)**
- A1 · WCAG 2.1.4 character-key shortcuts (G05): make single-char shortcuts disableable or inapplicable when typing in inputs. Owner: engineering. Acceptance: with an input focused, `f/c/h/r` type text; a settings toggle disables shortcuts; keyboard-only walkthrough passes. Gate reason: accessibility obligation for any public deployment.
- A2 · No-regression of planner guarantees and job hardening (strengths table). Gate reason: contractual promise in README (limits) + data-integrity.

**Kano + RICE** (Reach ⚠️ estimate 100 active users/quarter — no telemetry; Confidence from code-level verification)

| Item | Pillar | Kano | RICE (⚠️ est.) | Bucket | Target | Acceptance criteria |
|---|---|---|---|:---:|---|---|
| Settings persistence (zustand `persist`: per-frame recipes, export prefs, AI config sans key) | 4 | Must-Be | 100×2×0.9÷0.5 = **360** | Quick Win | v1.2.0 | Reload mid-batch restores recipes; storage schema versioned; AI key never persisted |
| Onboarding + help dialog (first-run choice: demo vs configure AI; shortcut cheat-sheet) | 5 | Must-Be | 100×2×0.8÷1 = **160** | Quick Win | v1.2.0 | Fresh profile sees it once; reachable again via `?` / Consistent Help placement (3.2.6) |
| Undo for destructive actions (clear/remove) | 3 | Performance | 100×1×0.8÷1 = **80** | Quick Win | v1.2.x | Undo restores blob URLs and settings; no orphaned objectURLs (leak check) |
| Quality benchmark harness (PSNR/LPIPS fixtures vs bicubic; ESRGAN via local inference when configured) | 1/6 | Must-Be for claims | 100×2×0.7÷2 = **70** | Strategic Bet | v1.3.0 | Report committed to `docs/product/`; tiny-text fixture added; repeatable `npm run bench` |
| Publish HTTP API docs + optional webhook on job completion | 7 | Performance | 100×1×0.7÷1 = **70** | Table Stakes | v1.3.0 | OpenAPI spec in repo; webhook signed, opt-in; smoke covers it |
| Folder ingest (directory picker, >24 queue) | 1 | Performance | 100×1×0.6÷1.5 = **40** | Backlog | v1.4 | Cap messaging clear; partial failure per-frame |
| Local usage stats (images, avg time, provider mix) | 2 | Attractive | 100×0.5×0.8÷0.5 = **80** | Backlog | v1.4 | Stored locally only; reset control |
| i18n | 5 | Indifferent now | — | **Conscious non-goal** | — | Revisit when a non-English segment is evidenced |
| RAW input | 1 | Indifferent for web segment | — | **Conscious non-goal** | — | Browser decode limits; revisit if segment demands |

**Prior-version check (G-priorities):** vs baseline `29c392a`, v1.1.0 *added* hardening + AI + MCP without dropping strengths (E15). Keep the regression tests green through v1.2.

---

## 9. Limitations & source index

- Rival hands-on usability: **not tested** (no runnable binaries/accounts) — their pillar-3/5 scores rest on third-party tests and docs (`documented only`/`observed`), not matched-condition reproduction.
- Our contrast/CWV: not instrumented — `⚠️ estimate` / `N/A`; run an automated contrast + Lighthouse pass in v1.2 (cheap, closes two evidence holes).
- Review-volume heuristic unmet (2–4 tests per rival, disclosed methods); sentiment = leads.
- Topaz pricing has changed repeatedly since Oct 2025 (E13 flags variance) — verify before quoting externally.
- Reach: no telemetry exists; all RICE Reach values are **⚠️ estimates** with stated assumptions (100 users/quarter).
- Sources: E01–E15 rows above; URLs inline. Standards cited by name: WCAG 2.2 (W3C, 12 Dec 2024 update), Nielsen heuristics, Kano, RICE (Intercom), Core Web Vitals p75 thresholds (web.dev).
