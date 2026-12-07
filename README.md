# Ai_UpScaler — AI Image Upscaler Studio

A dark studio workspace for restoring and upscaling images to exact 4K, with faithful and
generative engines, a batch queue and 300 DPI print export.

**Live app:** [https://ai-upscaler-vibe-coder17.vercel.app](https://ai-upscaler-vibe-coder17.vercel.app) —
no account, no API key, the on-device engine runs in your browser.

![Ai_UpScaler studio — before/after split view of a 4K upscale](docs/screenshots/studio-workspace.png)

<p align="center">
  <img src="docs/screenshots/studio-empty.png" alt="Ai_UpScaler drop zone with the AI provider dropdown" width="49%">
</p>

```bash
npm install
npm run dev        # http://localhost:3000
npm run verify     # typecheck + unit tests + build
npm run smoke      # API contract checks against a running server (add --heavy for the 413 path)
npm run smoke:ai   # offline AI-provider end-to-end (spins up a mock OpenAI server)
```

No API keys are needed. With no credentials configured, Lumina runs its **on-device engine**, which
performs real pixel work in your browser (see [Engines](#engines)).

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
│     ├─ DropZone.tsx                Upload surface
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
      └─ providers/                  on-device, replicate, fal, local + registry
```

## Engines

**Faithful** preserves structure, text and identity: structure-aware denoise, unsharp masking and
optional compression-artifact removal.

**Creative** synthesizes new micro-detail: seeded fractal value-noise modulated by local structure,
local-contrast (HDR) expansion and fractality octaves, blended back toward the source by
`resemblance`. The guidance prompt seeds the synthesis and is forwarded to remote creative models.

**Face recovery** maps face regions on-device (skin-chroma segmentation + connected components) and
re-details them separately. It is force-paused above 60 creativity to prevent generative drift.

### On-Device engine (default)

With no credentials configured, the on-device provider validates the plan server-side and executes
the pipeline **in your browser**:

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
| `OPENAI_API_KEY` / `OPENAI_BASE_URL` | OpenAI-compatible | Any `/v1` endpoint: OpenAI, Gemini, OpenRouter, Groq, Together, Ollama, LM Studio, vLLM, or any custom OpenAI-compatible service |

When several credentials are present, the studio prefers the OpenAI-compatible
provider (configurable in the AI panel), then Replicate, Fal, local — and the
on-device engine only when nothing is configured. `UPSCALE_PROVIDER` pins one explicitly.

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

## AI provider (OpenAI-compatible, default)

The **AI provider** section of the inspector configures any OpenAI-compatible
endpoint — the same protocol spoken by hosted providers and local runtimes:

- **Presets:** OpenAI, Google Gemini (compatibility layer), OpenRouter, Groq,
  Together AI, Ollama, LM Studio, vLLM / custom.
- **Base URL + API key** with a masked display (`sk-ab…1234`); re-saving model
  picks never requires re-pasting the key. Keys live in server memory only —
  never written to disk.
- **Auto model fetch:** the Fetch button calls `GET {baseUrl}/models`, filters
  image-capable and vision-capable models, and caches for five minutes.
- **Smart context:** sends a downscaled copy of the frame to the vision model
  and applies a suggested recipe (preset, engine, denoise, sharpen, creative
  params, face recovery) with a one-sentence rationale. Suggestions are
  editable settings, never forced.
- **Remote upscaling** uses `POST {baseUrl}/images/edits` (JSON first, strict
  multipart fallback). The result is finalized to the exact planned 4K
  dimensions in the browser, so exports stay 4K-exact.

Runtime configuration API: `GET/PUT/DELETE /api/ai/config`,
`GET /api/ai/models?refresh=1`, `POST /api/ai/analyze`.

## MCP server — drive Ai_UpScaler from any IDE

`mcp/server.mjs` is a zero-dependency MCP (Model Context Protocol) stdio
server exposing the running studio to MCP-capable IDEs and assistants:

| Tool | Purpose |
| ---- | ------- |
| `ai_upscaler_health` | Confirm the studio is reachable; provider count and AI config source |
| `ai_upscaler_status` | Providers, AI config (masked), limits |
| `ai_upscaler_configure` | Set preset / base URL / API key / models at runtime |
| `ai_upscaler_models` | Auto-fetch the model catalogue |
| `ai_upscaler_analyze` | Smart-context settings suggestion for an image file |
| `ai_upscaler_upscale` | Upscale a local file and save the 4K result next to it |
| `ai_upscaler_job` | Poll a job by id |

The original `lumina_*` names still work as aliases.

### One-command install for all IDEs

Start the studio first (`npm run dev` or `npm start`), then:

```bash
npm run mcp:install
```

The installer registers `ai-upscaler` in **ZCode, Qoder, WorkBuddy,
Antigravity IDE, MiniMax, and AutoClaw** (plus the Antigravity/Gemini global
config). Existing servers are preserved and a timestamped `.bak` is written
next to each modified file. Preview with `node mcp/install.mjs --dry-run`.

Per-IDE paths and a generic JSON snippet: [`mcp/README.md`](./mcp/README.md).

```jsonc
// Any MCP client: .mcp.json · Claude Desktop: mcpServers
{
  "mcpServers": {
    "ai-upscaler": {
      "command": "node",
      "args": ["<repo>/mcp/server.mjs"],
      "env": {
        "AI_UPSCALER_URL": "http://127.0.0.1:3000",
        "LUMINA_URL": "http://127.0.0.1:3000"
      }
    }
  }
}
```

The server talks to the studio's HTTP API, so IDE-driven runs use exactly the
same job pipeline, limits and provider resolution as the browser.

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

There are **no artificial product limits**:

- No file-size cap and no batch-count cap — add as many frames as your machine can hold.
- No format gate beyond what your browser can decode: PNG, JPG, WebP, AVIF, GIF, BMP, SVG,
  TIFF, HEIC and more (the on-device engine accepts any decodable image).
- The renderer clamps output gracefully to browser canvas ceilings (16,384 px edge / 120 MP) —
  oversized targets are downscaled with a `clamped` flag, never rejected.
- The remote-provider upload path carries a server stability guard only, tunable via
  `LUMINA_MAX_UPLOAD_MB` (default 512 MB). On-device jobs upload nothing, so they have no size limit.
- Jobs live in memory for 30 minutes; the registry is per server instance.

Per-frame settings live in Zustand, so switching frames in the filmstrip restores that frame's
recipe. **Copy to all** applies the active recipe across the batch.

## Install as an app

The studio ships as an installable web app (PWA). Visit the site in Chrome or Edge and use the
install icon in the address bar ("Install Ai_UpScaler"), or on iOS: Share → Add to Home Screen.
The installed copy runs standalone with the on-device engine — no server round-trip for the
default pipeline.

## Deploy to Vercel

The studio is a standard Next.js 15 app and deploys to Vercel as-is:

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fmanjayofficial01-ui%2FAiUpScaler&project-name=ai-upscaler)

Or from the CLI:

```bash
npm i -g vercel && vercel --prod
```

Deployment notes:

- **Live instance:** https://ai-upscaler-vibe-coder17.vercel.app

- **No environment variables are required.** With no credentials the studio serves the on-device
  engine, which runs entirely in the browser — that is the recommended public deployment.
- Optional AI providers are configured via the in-app AI panel (memory-only) or env vars
  (`OPENAI_API_KEY`, `OPENAI_BASE_URL`, …) set in the Vercel dashboard. Keys are never persisted
  to disk and never serialised unmasked in API responses.
- The job registry is per server instance (in memory, 30-minute TTL). On-device jobs work
  unchanged on serverless; remote-provider jobs are best suited to a long-running host
  (Docker, VPS, your own Node server) because serverless instances do not share memory.

## Author & License

**Author / Developer:** Manjay Dongol · Nepal

Released under the [MIT License](./LICENSE).
