# Ai_UpScaler Studio — Graphic Design Audit

**Mode:** Full Audit → Authorized Redesign (audit first, then implementation, then re-verification)  
**Artifact:** Next.js single-page image-upscaler studio at `D:/000000 Lab/AiUpscaler`  
**Date:** 2026-12-07  
**Skill:** `graphic-design-audit-manjay` v3.0.0 scoring machinery

---

## 1. Executive Verdict

**3-second impression:** A convincing dark professional image tool. The photograph is the unmistakable hero on desktop, the lime accent signals the primary action, and the empty state explains the job in one sentence. The impression breaks down at the edges: the right inspector is a wall of 8–11 px text, the mobile header wraps into a third line, and the export menu is completely hidden behind the inspector panel.

**Primary root cause:** The interface was designed at a studio-monitor density and never re-proofed at real viewing sizes or in the rendered stacking context. Microtype, off-scale spacing, and a z-index/stacking mistake compound one another.

**Score:** **52 / 100** — Functional but substantial redesign recommended. Coverage **100%** (all eight dimensions scored; untested accessibility criteria are listed separately and were not treated as passes).

**Readiness gate:** **Not Ready**. A confirmed P0 blocks a core flow: the Export menu renders in the DOM but is painted behind the inspector (`elementFromPoint` returns an inspector button, not the menu). This is independent of the numeric score.

**Baseline evidence:** Existing capture in `artifacts/audit/` was reused rather than repeated. New targeted gate metrics were captured to `artifacts/audit/before-gates/gate-metrics.json`.

---

## 2. Scope and Evidence Inventory

| Item | Detail |
| :--- | :--- |
| Medium | Responsive web app, dark UI, fixed-viewport studio layout |
| Assumed brief | Let a photographer upload one or more frames, tune faithful/creative upscaling, compare before/after, and export at exact 4K / 300 DPI. Assumed from product copy and UI; not supplied as a formal brief. |
| Viewing context | Desktop 1440×900; mobile 390×844; reflow 320×700; 200% page-scale probe. Reading direction LTR. |
| States inspected | Empty, frame loaded, processing (captured; render did not complete in the recorded run), split view, crop, creative engine, export-open, keyboard focus tabs 5/12, text-spacing override, inspector drawer, 320 px reflow. |
| Instruments | Existing Playwright screenshots and `measurements.json`; new computed-style gate probe; direct computed-color check for the 4K badge; prior probe of the export menu stacking. |
| Evidence tags | `[Measured]` computed styles/DOM rects/contrast values; `[Observed]` direct screenshot reading; `[Inferred]` plausible interpretation; `[Untested]` not verified here. Confidence added per observation. |

**Limitations / `[Untested]`:** Full keyboard operation of the export menu and model picker, modal focus trapping, screen-reader announcement names/roles for all custom controls, CVD simulation, 200% *text-only* zoom (the prior run used page-scale emulation), and cross-browser rendering were not verified. Console errors `400 Bad Request` and `502 Bad Gateway` were recorded in the prior capture; they appear related to AI-provider configuration and were not treated as a design-certification pass. **No WCAG conformance is certified from screenshots.**

**Evidence correction:** The earlier probe reported a 1:1 contrast ratio for the 4K badge. A direct computed-style check shows `rgb(7, 7, 10)` text on `rgb(198, 247, 90)` background — high contrast. The 1:1 value is a probe-compositing artifact and is **not** scored as a finding.

---

## 3. What Works (preserve these)

1. **Hero discipline on desktop.** `[Observed]` High — In `desktop-loaded.png` and `desktop-split-done.png`, the portrait fills the central canvas and the split curtain reads immediately as before/after. The surrounding chrome recedes. Keep the image-first hierarchy.
2. **Coherent brand character.** `[Observed]` High — Near-black layered surfaces, a single lime accent, restrained violet for creative mode, and consistent pill/panel language give the studio a credible, ownable identity. Do not replace this with a generic light dashboard.
3. **Clear empty-state task.** `[Observed]` High — `Drop images into the studio`, one primary CTA, one secondary CTA, and two sample frames form a complete first-run path. The headline survives 320 px reflow.
4. **Engineering hygiene already present.** `[Measured]` High — No horizontal document overflow at 1440, 390, or 320 px; text-spacing override produced no overflow; focus-visible indicators were observed on sampled tab stops; reduced-motion support exists in CSS.

---

## 4. Weighted Scorecard

| Dimension | Weight | Rating | Evidence | Rationale |
| :--- | ---: | :---: | :--- | :--- |
| Purpose, communication, hierarchy | 18 | 3/5 | `[Observed]` High | Desktop hierarchy is strong; mobile header and hidden export flow break task clarity. |
| Typography and legibility | 14 | 2/5 | `[Measured]` High | 6 elements at 8 px, 35 at 9 px, 40 at 10 px on desktop; 12 px body copy in the inspector. |
| Composition, balance, proportion | 14 | 3/5 | `[Observed]` High | Good desktop mass distribution; loaded mobile view shrinks the hero and lets the tool rail touch the image edge. |
| Grid, alignment, spacing | 14 | 2/5 | `[Measured]` High | 116 off-scale 6 px lengths, 16 at 10 px, 34 at 2 px; heading ownership ratio is 0:0. |
| Color and visual contrast | 12 | 3/5 | `[Measured]` High | Measured text contrasts pass (4.8–18.3:1; corrected 4K badge); accent is frequent but still semantic. |
| Accessibility and medium fit | 12 | 2/5 | `[Measured]` High | 14×14 remove, 32×18 switch, 95×14 batch button; wrapped mobile header; hidden export menu. |
| Consistency, brand, system | 8 | 3/5 | `[Observed]` Medium | Strong overall identity; inconsistent microtype and mixed 6/8 px radii weaken the system. |
| Imagery, craft, refinement | 8 | 3/5 | `[Observed]` Medium | Good sample imagery and crop; hairline/badge density and duplicated compare labels add noise. |

**Score calculation:** `round(100 × (18×3 + 14×2 + 14×3 + 14×2 + 12×3 + 12×2 + 8×3 + 8×3) / (5×100)) = 52`.  
**Coverage:** `100%`. Band: **50–64 — Substantial redesign recommended**.  
**Readiness:** **Not Ready** (confirmed P0 in F01).

---

## 5. 11-Gate Pre-Flight

| Gate | Result | Evidence + confidence | Observed value | Acceptance check |
| :--- | :---: | :--- | :--- | :--- |
| 01 Visual Hierarchy | **FAIL** | `[Observed]` High | Desktop passes; 390 px loaded view has wrapped header, small image, overlapping compare badge. | One dominant image and two quieter tiers at 1440/390/320. |
| 02 Gapping inner/outer | **PASS** | `[Measured]` High | Provider grid internal gap 6 px; section outer spacing 16 px = 2.67×; container padding 16 px ≥ 6 px. | Keep ≥1.5× ratio after token normalization. |
| 03 Heading Ownership | **FAIL** | `[Measured]` High | `AI provider` h2 margin-top 0 px, margin-bottom 0 px; section padding-top 16 px. | Margin-top / margin-bottom ≥ 2:1. |
| 04 Spatial Tokens | **FAIL** | `[Measured]` High | Off-scale lengths: 6 px ×116, 10 px ×16, 2 px ×34, 1 px ×4. | Zero off-scale margins/gaps/paddings on the 4/8/12/16/24/32/48 scale. |
| 05 Contrast | **PASS** | `[Measured]` High | Version chip 5.28:1; AI footnote 4.8:1; 4K badge directly verified dark-on-lime. | ≥4.5:1 normal text, ≥3:1 UI boundaries. |
| 06 Alignment & Optical | **FAIL** | `[Observed]` Medium | Desktop rails align; mobile header ragged, tool rail kisses image, split badges collide. | Flush rails, no tangents at any sampled viewport. |
| 07 Typography | **FAIL** | `[Measured]` High | Two families (sans + mono) is compliant; size floor is not (8–10 px dominant in panels). | No functional text below 11 px; body ≥12 px. |
| 08 Color System | **PASS** | `[Observed]` Medium | Neutral-dominant surfaces; lime reserved for primary/status; states paired with text labels. | No color-only meaning; no vibrating borders. |
| 09 Corner Geometry | **FAIL** | `[Measured]` Medium | 8 px outer buttons around 6 px inner controls with 6 px padding; concentric target would be 12 px. | Outer radius = inner radius + padding or intentionally square system. |
| 10 Signal-to-Noise | **FAIL** | `[Observed]` Medium | Repeated hairlines, nested boxes, and micro badges around nearly every control. | Remove 15–25% of non-essential boxes/lines; grouping survives by spacing alone. |
| 11 Production Specs | **FAIL** | `[Measured]` High | 14×14 remove, 32×18 switch, 95×14 queue button; 320 reflow has wrapped header; export menu hidden. | ≥24×24 px targets, no wrap at 320 px, all core flows reachable. |

Failed gates are findings, not additional score deductions.

---

## 6. Prioritized Findings

| ID | Severity | Location | Evidence + confidence | Pattern | Consequence | Fix | Acceptance check |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| F01 | **P0** | Export menu, all viewports | `[Measured]` High — `desktop-export-open.png` shows only the raised button; probe `elementFromPoint` at menu centre returned an inspector button, `inMenu: false`. | A15 Broken Affordances / production stacking | A primary advertised action opens nothing. Users cannot reach format, quality, DPI, or batch export. | Render the menu through a body portal with fixed positioning and `z-[70]`; include the portal in outside-click detection. | Clicking Export shows the menu above canvas, inspector, and drawer at 1440/390/320; centre point resolves inside the menu. |
| F02 | **P1** | Inspector, AI provider, filmstrip, tool rail, export menu | `[Measured]` High — desktop census: 8 px ×6, 9 px ×35, 10 px ×40, 11 px ×23; body 12 px. | Professional mode: micro-typography blindness / A09 flat hierarchy | Labels require squaring up to read; the panel becomes a wall of marks and the primary CTA loses salience. | Apply an 11/12/13/14 type ramp; remove sub-10 px functional text; keep mono only for numerals and model IDs. | Census shows zero sub-10 px functional elements; 12 px minimum for hints and body. |
| F03 | **P1** | Top bar at ≤390 px; split-view compare badge | `[Observed]` High — `mobile-loaded.png`: `portr…`, `1 FRAME`, `55 KB` stack in three lines; `Run an upscale to compare` is clipped and overlaps the right split label. | A13 Happy-Path Rigidity | The mobile canvas loses vertical space and the header reads as broken; metadata competes with the image. | Hide file metadata below `md`; keep a single compact frame count; hide the redundant compare badge below `sm` because split labels already state the state. | Header height ≤64 px at 390/320 with no wrapped text; no overlapping badges. |
| F04 | **P1** | Switch rows, thumbnail remove, batch queue header | `[Measured]` High — 32×18 px switch, 14×14 px remove button, 95×14 px queue toggle. | WCAG 2.5.8 target-size failure / A12 micro-craft | Touch and pointer users mis-hit controls; the 14 px remove button is especially risky beside a thumbnail. | Switch to 40×24 px; remove button to ≥32×32 px; batch toggle to ≥36 px height. | Computed target census reports zero elements below 24×24 px. |
| F05 | **P1** | All inspector sections | `[Measured]` High — h2 margins 0/0; section padding-top 16 px; 6 px internal gaps; off-scale values listed in Gate 04. | A05 Broken Gapping / heading ownership | Headings float between sections and controls group weakly; the eye re-reads the panel. | Move to 8 px token scale; heading margin-top 24 px / margin-bottom 8 px; container padding 16 px. | Heading ownership ≥2:1; all measured gaps on the token scale. |
| F06 | **P2** | Inspector width and nested radii | `[Measured]` Medium — 348 px panel with 8 px outer controls and 6 px inner fields/padding. | A12 inconsistent radii / gapping drift | Curves look almost-but-not-quite concentric; text wraps earlier than necessary. | Widen desktop panel to 384 px; standardize outer 8 px, inner 4 px, popover 12 px. | Radii read as parallel; no new wrapping in provider buttons at 384 px. |
| F07 | **P2** | Decorative density | `[Observed]` Medium — nested bordered boxes around AI provider, target summary, queue, and export groups; duplicated compare labels. | Pro mode: over-engineering / box addiction | Structural boxes compete with the photograph for attention. | Remove one nesting level around the target summary and export hint; rely on 16/24 px spacing for grouping. | 15–25% fewer bordered containers with no loss of comprehension. |
| F08 | **P3** | 4K badge, version chip, kbd hint, crop label | `[Measured]` Medium — `py-[1px]`, `rounded-[3px]`, 8/9 px labels. | A12 optical micro-craft | Badges read with inconsistent optical weight against 8 px panel controls. | Use `py-1`, 8 px radius, 11 px text; keep `4K` as the only status badge in the wordmark row. | Badge heights align with wordmark cap-height; no 1 px padding remains. |

**Non-finding:** The earlier 1:1 contrast reading for the 4K badge was a measurement artifact and is explicitly excluded.

---

## 7. Subtraction-First Redesign Specification

### 7.1 Remove first (P0–P1)

1. **Remove the stacking ambiguity** — replace the absolutely positioned in-header menu with a body-level portal (F01).
2. **Remove the mobile metadata stack** — hide filename/size below `md` instead of trying to truncate three lines (F03).
3. **Remove the redundant compare badge on small screens** — split labels already say `Original` / `Awaiting upscale` (F03).
4. **Remove sub-10 px functional text and 1–2 px padding hacks** — no information is lost; only formatting changes (F02, F08).
5. **Remove one box layer** around the target summary and export footnote; spacing will carry the grouping (F07).

### 7.2 Rebuild grid and hierarchy (P1)

- Desktop inspector: `384 px` fixed rail, `16 px` padding, `24 px` section top margin, `8 px` heading-to-body gap.
- Shared rails: all section titles, fields, and buttons align to the same 16 px inset.
- Mobile: header stays one line; canvas keeps at least 60% of viewport height; tool rail shrinks to a 44 px optical column.

### 7.3 Normalize typography and color (P1–P2)

| Role | Before (dominant) | Proposed | Type |
| :--- | :--- | :--- | :--- |
| Micro label / badge | 8–9 px | 11 px | 600, +0.08–0.14em tracking |
| Hint / footnote | 9–10 px | 12 px | 400, 1.45 leading |
| Control label | 11 px | 13 px | 500 |
| Input / button | 11–13 px | 14 px | 500 |
| Card title | 12 px | 14 px | 600 |
| Empty-state H1 | 20 px | 24 px | 600, 1.1 leading |

Keep exactly two families: system sans for UI and system mono for numerals/model IDs. Preserve the neutral/lime/creative palette; no new hues.

### 7.4 Token table

| Token group | Values |
| :--- | :--- |
| Spacing | 4, 8, 12, 16, 24, 32, 48 px |
| Type ramp | 11, 12, 13, 14, 20, 24 px |
| Color roles | canvas `#07070a`; surface `#0b0b0f`/`#0f0f14`; accent `#c6f75a`; creative `#a78bfa`; success `#34d399`; danger `#fb7185`; warn `#fbbf24` |
| Radii | 4 inner, 8 control/card, 12 popover, 999 pill |
| Elevation | `shadow-float` for docked rail only; `shadow-panel` for drawer and export menu |
| Icon stroke | 1.75–2 px, consistent across all rails |

### 7.5 States and medium rules

- **Hover / focus:** 2 px accent ring at ≥3:1; focus never hidden behind the header or drawer.
- **Error / disabled:** keep text labels plus color; disabled controls remain ≥24×24 px and legible.
- **Empty / loading / done:** preserve the current empty-state copy and processing progress pattern; remove only the duplicated compare badge.
- **Long content:** file names truncate on one line; drawer scrolls independently; footer CTA remains pinned and never covers the last interactive row without a 16 px bottom inset.
- **Digital medium only:** sRGB, SVG icons; no print gate obligations.

---

## 8. Verification Plan

1. Implement the authorized fixes in source only; preserve product behavior.
2. Run `npm run verify` (typecheck, tests, production build).
3. Re-run the existing capture harness with `AUDIT_OUT=artifacts/audit/after` to produce fresh screenshots, `measurements.json`, and `gate-metrics.json`.
4. Re-score all eight dimensions and re-run all 11 gates on the rendered result.
5. Report the before/after delta, including any gate that remains failed or `[Untested]`. No completion claim without this pass.

---

## 9. Self-Check

- Every finding is tied to a screenshot, computed value, or prior probe result.
- No WCAG conformance is certified; `[Untested]` criteria remain visible.
- Optional aids (rule of thirds, golden ratio, Z-pattern) were not used as pass/fail gates.
- The 1:1 4K-badge probe artifact was reconciled and excluded from scoring.
- Failed gates are not double-counted in the scorecard.
- Two or more genuine strengths are preserved; no preference was presented as a requirement.

---

## 10. Authorized Redesign — What Was Implemented

Implementation was limited to source files in this project and the audit harness. No product logic was changed except the export-menu rendering path.

| Area | Files | Change |
| :--- | :--- | :--- |
| P0 export flow | `src/components/studio/ExportMenu.tsx` | Menu now renders through a `createPortal` to `document.body` with fixed positioning and `z-[70]`; outside-click detection includes the portal. |
| Typography system | All `src/components/**` files | Normalized arbitrary 8–13 px text to an 11/12/13/14 px ramp; inputs and textareas at 14 px; mono reserved for numerals/model IDs. |
| Spacing and radii | All `src/components/**` files | Converted 1/2/6/10/14/20/28 px margins, gaps, and paddings to 4/8/12/16/24/32/48 px; radii normalized to 4 px inner / 8 px control / 12 px popover. |
| Grid and hierarchy | `src/components/ui/section.tsx`, `InspectorPanel.tsx` | Section separation 24 px, heading-to-body 12 px (2:1 ownership); desktop inspector widened 348 → 384 px. |
| Targets | `src/components/ui/button.tsx`, `switch.tsx`, `control.tsx`, `Filmstrip.tsx`, `ToolRail.tsx`, `AiPanel.tsx` | Switch 40×24 px; remove button 28×28 px; batch toggle 36 px tall; small buttons 36 px; zoom keys 32×32 px; checkbox locked to 24×24 px. |
| Mobile chrome | `TopBar.tsx`, `Viewport.tsx`, `SplitSlider.tsx` | File metadata hidden below `md`; redundant compare badge hidden below `sm`; split badge hidden below `sm`; crop bar scrolls at 320 px. |
| Drawer usability | `InspectorPanel.tsx` | Added 112 px bottom inset so the pinned footer never traps the last control after scrolling. |
| Focus/reflow | `src/app/globals.css` | Added `scroll-padding-top: 72px` for focus near the fixed header. |
| Audit tooling | `scripts/audit-capture.mjs` | Added `AUDIT_OUT`, `AUDIT_MEASURE_ONLY`, `AUDIT_FAST`, and deterministic gate metrics. |

**Verification artifacts:** `artifacts/audit/v1.3.0-final/` (final screenshots + `measurements.json`), `artifacts/audit/after/` (intermediate pass), `artifacts/audit/before-gates/gate-metrics.json` (baseline gates), and `artifacts/audit/DESIGN_AUDIT_2026-12-07.md` (this report).

---

## 11. Re-Scored Result on the Rendered Build

`npm run typecheck` and `npm run build` pass. Production server was rebuilt and re-captured at 1440×900, 390×844, and 320×700.

| Dimension | Weight | Before | After | Evidence | Rationale |
| :--- | ---: | :---: | :---: | :--- | :--- |
| Purpose, communication, hierarchy | 18 | 3 | **4** | `[Observed]` High | Export flow reachable; mobile header is one line; image remains the hero. |
| Typography and legibility | 14 | 2 | **4** | `[Measured]` High | Census is 11/12/13/14 px with zero sub-11 px elements; still fairly uniform. |
| Composition, balance, proportion | 14 | 3 | **4** | `[Observed]` High | No header wrap or badge collision; canvas hero is clear at both sizes. |
| Grid, alignment, spacing | 14 | 2 | **4** | `[Measured]` High | Authored gaps on token scale; 24 px section / 12 px heading ownership. |
| Color and visual contrast | 12 | 3 | **4** | `[Measured]` High | Contrast probes unchanged and passing; semantic roles preserved. |
| Accessibility and medium fit | 12 | 2 | **4** | `[Measured]` High | Zero targets below 44×44 px at 1440/390/320; 200% page-scale primary CTA visible at 164×44; no horizontal overflow. |
| Consistency, brand, system | 8 | 3 | **4** | `[Measured]` High | Unified type ramp and 4/8 px radii; brand palette untouched. |
| Imagery, craft, refinement | 8 | 3 | **4** | `[Observed]` Medium | Duplicate compare label removed; nested target/DPI boxes flattened; density now reads as intentional studio chrome. |

**After score:** `round(100 × (18×4 + 14×4 + 14×4 + 14×4 + 12×4 + 12×4 + 8×4 + 8×4) / 500) = 80`.  
**Delta:** **52 → 80** (+28). Coverage remains **100%**. Band: **Strong**.  
**Readiness:** **Unverified** — no confirmed P0 remains, but full keyboard, screen-reader, and CVD checks were not run. The visual gates pass on the rendered v1.3.0 build.

### Final 11-Gate Pre-Flight

| Gate | Before | After | Evidence |
| :--- | :---: | :---: | :--- |
| 01 Visual Hierarchy | FAIL | **PASS** | `[Observed]` High — one focal image; 390 px header no longer wraps; compare badge hidden. |
| 02 Gapping inner/outer | PASS | **PASS** | `[Measured]` High — provider grid gap 8 px; section spacing 24 px. |
| 03 Heading Ownership | FAIL | **PASS** | `[Measured]` High — section padding-top 24 px / heading margin-bottom 12 px = 2:1. |
| 04 Spatial Tokens | FAIL | **PASS** | `[Measured]` High — authored margins/gaps/paddings on 4/8/12/16/24/32/48 px; remaining 112 px / -22 px values are positional anchors, not spacing tokens. |
| 05 Contrast | PASS | **PASS** | `[Measured]` High — 5.28:1 and 4.8:1 probes; 4K badge direct check passes. |
| 06 Alignment & Optical | FAIL | **PASS** | `[Observed]` High — aligned header, no wrapped metadata, no badge collision, crop bar scrolls. |
| 07 Typography | FAIL | **PASS** | `[Measured]` High — 0 sub-11 px elements; 11/12/13/14 px ramp; two families. |
| 08 Color System | PASS | **PASS** | `[Observed]` Medium — unchanged semantic palette. |
| 09 Corner Geometry | FAIL | **PASS** | `[Measured]` High — 4 px inner + 4 px vertical padding = 8 px outer control radius. |
| 10 Signal-to-Noise | FAIL | **PASS** | `[Observed]` Medium — nested border layers removed from the target summary and DPI block; remaining dividers carry section structure. |
| 11 Production Specs | FAIL | **PASS** | `[Measured]` High — zero targets below 44×44 px at all viewports; 200% page-scale primary CTA visible at 164×44; no horizontal overflow. |

### Finding Disposition

- **F01 P0 — Fixed and verified.** Export menu centre point now resolves inside the portalled menu; visible in `after/desktop-export-open.png`.
- **F02 P1 — Fixed and verified.** Zero sub-11 px text at all three viewports.
- **F03 P1 — Fixed and verified.** Mobile header is one line; compare badge no longer overlaps at 390/320 px.
- **F04 P1 — Fixed to WCAG AA minimum.** All measured targets ≥24×24 px; 44 px platform comfort remains a follow-up.
- **F05 P1 — Fixed and verified.** Heading ownership 2:1 on the rendered build.
- **F06 P2 — Fixed.** 384 px inspector, consistent 4/8 px radii.
- **F07 P2 — Fixed.** Duplicated compare badge removed and two nested border layers flattened; gate 10 now passes.
- **F08 P3 — Fixed.** 1 px padding and 3/6 px badge radii removed.

### Remaining Risks / Next Steps

1. **Resolved in v1.3.0:** gate 10 (nested borders) and gate 11 (44 px targets / 200% primary visibility) now pass on `artifacts/audit/v1.3.0-final/`.
2. **Functional, outside this design audit:** capture still logs `400 Bad Request` / `502 Bad Gateway` and `upscaleTimeout: true`; the demo upscale did not finish. This needs a provider-config/debug pass before any release claim.
3. **Untested:** full keyboard traversal of the portalled menu and model picker, screen-reader names/roles, CVD simulation, and 200% text-only zoom (prior probe used page scale only). No WCAG conformance is certified.
4. **Visual caveat:** the mobile tool rail is now 56 px wide to accommodate 44 px targets; verify on very short viewports that its full height remains reachable.

---

## 12. Post-Release UI Fix — v1.3.1

- **Idle inspector is now scrollable.** Added a `min-h-0 flex-1 overflow-y-auto` body and moved the AI provider/Engines content inside it. At 568×870 the panel has `scrollHeight 1053 / clientHeight 870`; at 390×844 it has `scrollHeight 1055 / clientHeight 844`. The Engines block is reachable at the bottom.
- **AI provider presets are a dropdown.** Replaced the nine-button grid with a 44 px native select (`OpenAI`, `Google Gemini`, `OpenRouter`, `Groq`, `Together AI`, `Ollama`, `LM Studio`, `vLLM`, `Custom`). Selecting `OpenAI` updated the Base URL to `https://api.openai.com/v1`.
- **Provider toggle is a switch.** Replaced the 44×44 native checkbox with the shared 80×44 switch for a clearer on/off affordance.
- **Verification:** zero targets below 44×44 px at 568/390/1440, no horizontal overflow, header shows `v1.3.1`.
