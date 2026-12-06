# Lumina 4K — AI Image Upscaler Studio

A dark studio workspace for restoring and upscaling images to exact 4K, with faithful and
generative engines, a batch queue and 300 DPI print export.

```bash
npm install
npm run dev        # http://localhost:3000
npm run verify     # typecheck + unit tests + build
npm run smoke      # API contract checks against a running server (add --heavy for the 413 path)
```

No API keys are needed. With no credentials configured, Lumina runs its **demo engine**, which
performs real pixel work on-device (see [Engines](#engines)).

---

## Stack

| Layer            | Choice                                                            |
| ---------------- | ----------------------------------------------------------------- |
| App              | Next.js 15 (App Router), React 19, TypeScript                     |
| Styling          | Tailwind CSS 3.4, shadcn/ui-style Radix primitives, Lucide icons   |
| State            | Zustand (per-image settings, view state, queue)                   |
| Canvas           | HTML5 Canvas pipeline + CSS-transform pan/zoom viewport           |
| Jobs             | Next.js Route Handlers, in-memory job registry, polling + cancel   |
| Export           | Client-side encoding, PNG pHYs / JPEG JFIF density, JSZip batch    |

## Project structure

```
src/
├─ app/
│  ├─ layout.tsx                     Root shell + metadata
│  ├─ page.tsx                       / → Studio
│  ├─ globals.css                    Dark studio tokens, surfaces, utilities
│  ├─ icon.svg
│  └─ api/upscale/
│     ├─ route.ts                    GET provider config · POST create job
│     └─ [jobId]/
│        ├─ route.ts                 GET status/poll · PATCH checkpoint · DELETE cancel
│        └─ result/route.ts          Streams remote provider output
├─ components/
│  ├─ ui/                            button, slider, switch, tooltip, segmented,
│  │                                 section, control (slider/switch/number rows), toaster
│  └─ studio/
│     ├─ Studio.tsx                  Shell, keyboard shortcuts, global drop
│     ├─ TopBar.tsx                  Logo, filename, resolution badge, export
│     ├─ ToolRail.tsx                View modes, zoom, pan, face map, crop, reset
│     ├─ Viewport.tsx                Pan/zoom canvas, split/side/single, crop overlay
│     ├─ SplitSlider.tsx             Draggable curtain + Original / 4K pills
│     ├─ ProcessingOverlay.tsx       Live step-by-step progress + cancel
│     ├─ InspectorPanel.tsx          Presets, engine, target, controls, face recovery, CTA
│     ├─ PresetGrid.tsx              Quick preset tiles
│     ├─ Filmstrip.tsx               Batch queue, statuses, process all, ZIP
│     ├─ ExportMenu.tsx              Format, quality, 300 DPI, batch export
│     ├─ DropZone.tsx                Upload surface + sample frames
│     └─ FaceOverlay.tsx             Face region map
└─ lib/
   ├─ types.ts                       Shared domain types
   ├─ presets.ts                     Preset recipes, defaults, face-recovery rule
   ├─ resolution.ts                  Smart 4K math, model multiplier, estimates
   ├─ render.ts                      On-device upscale pipeline (resample + detail passes)
   ├─ face-detect.ts                 Skin-chroma/connected-component face candidates
   ├─ export.ts                      Encoding, DPI metadata, downloads, ZIP
   ├─ store.ts                       Zustand store (per-frame settings, view, queue)
   ├─ client-job.ts                  Job orchestration: create, poll, render, cancel
   ├─ toast.ts / utils.ts
   └─ server/
      ├─ jobs.ts                     Job registry, phases, envelopes
      ├─ validate.ts                 Request normalisation and limits
      └─ providers/                  demo, replicate, fal, local + registry
```

## Engines

**Faithful** preserves structure, text and identity: structure-aware denoise, unsharp masking and
optional compression-artifact removal.

**Creative** synthesizes new micro-detail: seeded fractal value-noise modulated by local structure,
local-contrast (HDR) expansion and fractality octaves, blended back toward the source by
`resemblance`. The guidance prompt seeds the synthesis and is forwarded to remote creative models.

**Face recovery** maps face regions on-device (skin-chroma segmentation + connected components) and
re-details them separately. It is force-paused above 60 creativity to prevent generative drift.

### Demo engine (default)

There is no GPU in this host, so the demo provider validates the plan server-side and executes the
pipeline **on-device**:

1. **Analyzing** — crop + source preparation.
2. **Upscaling** — progressive 2× resampling steps (Lanczos-class) to the exact target, or
   progressive halving for downscales.
3. **Face recovery** — masked smoothing/contrast pass over detected face regions.
4. **Finalizing** — lossless PNG encode.

Outputs are genuine high-resolution pixels, so exports, comparison and batch ZIPs are fully testable
without credentials. Output is capped at 8192px on the long edge and 40 megapixels.

### Remote engines

Set any of the following to route jobs through a hosted provider. The adapter pattern in
`src/lib/server/providers/` resolves the first available provider (`UPSCALE_PROVIDER` can pin one).

| Variable                | Provider  | Models                                             |
| ----------------------- | --------- | -------------------------------------------------- |
| `REPLICATE_API_TOKEN`   | Replicate | `nightmareai/real-esrgan`, `philz1337x/clarity-upscaler` |
| `FAL_KEY`               | Fal.ai    | `fal-ai/real-esrgan` (faithful)                    |
| `LOCAL_INFERENCE_URL`   | Local     | Your Real-ESRGAN / Flux-Upscaler endpoint          |

```
POST $LOCAL_INFERENCE_URL
{ "image": "data:image/png;base64,…", "engine": "faithful",
  "scale": 4, "target": { "width": 3840, "height": 2160 },
  "prompt": "", "params": { "denoise": 22, "sharpen": 35, … } }

→ { "image_url": "https://…" }        # synchronous
→ { "status_url": "https://…" }       # async, poll for the same shape
```

Remote jobs store their provider URLs server-side; the browser only sees
`/api/upscale/:jobId/result`.

## API

`GET /api/upscale` → provider catalog + limits.

`POST /api/upscale`

```jsonc
{
  "engine": "faithful",
  "settings": { /* denoise, sharpen, target, creative params, face recovery */ },
  "source": { "name": "shot.jpg", "mime": "image/jpeg", "width": 1248, "height": 832 },
  "crop": { "x": 0, "y": 0, "w": 1, "h": 0.8 },
  "upload": "data:image/jpeg;base64,…"   // required only for remote providers
}
```

→ `201 { job: { id, provider, mode, status, phase, progress, plan, estimatedMs, phases, resultUrl } }`

`GET /api/upscale/:jobId` polls (and advances remote providers) ·
`PATCH /api/upscale/:jobId` records client-engine completion · `DELETE /api/upscale/:jobId` cancels.

### Smart 4K math

```
scale      = 3840 / max(width, height)          // crop-aware
target     = round(source × scale), even pixels
modelScale = 1 | 2 | 4 | 8                      // nearest supported multiplier
finalize   = exact high-quality resize to target dims
```

So a 960 × 540 frame lands on exactly 3840 × 2160 with a 4× inference pass plus a Lanczos-class
finalize, while a 3000 px frame runs at 1× and a clean downscale.

## Interaction

| Shortcut            | Action                          |
| ------------------- | ------------------------------- |
| `Space` (hold)      | Peek original                   |
| `+` / `-`           | Zoom in / out                   |
| `0`                 | Fit to screen                   |
| `1` / `2` / `4`     | 100% / 200% / 400%              |
| `Cmd/Ctrl + E`      | Export menu                     |
| `F` / `C` / `H`     | Face map / crop / pan tool      |
| `R`                 | Reset view                      |
| Arrow keys on handle| Nudge the split curtain         |

Mouse wheel zooms at the cursor, drag pans, double-click toggles fit/100%. Both comparison layers
share one transform so pan and zoom stay locked.

## Limits

- 25 MB per file, 24 frames per batch, PNG / JPG / WebP / AVIF.
- Source cap 80 MP; output cap 8192 px edge and 40 MP (browser canvas memory).
- Jobs live in memory for 30 minutes; the registry is per server instance.

Per-frame settings live in Zustand, so switching frames in the filmstrip restores that frame's
recipe. **Copy to all** applies the active recipe across the batch.
