import { defaultSettings } from "@/lib/presets";
import type { CropRect, EngineMode, Settings, TargetMode, UpscaleRequest } from "@/lib/types";
import { MAX_OUTPUT_EDGE, MAX_OUTPUT_PIXELS } from "@/lib/resolution";

const TARGET_MODES: TargetMode[] = ["4k", "2x", "4x", "8x", "custom"];
const ENGINES: EngineMode[] = ["faithful", "creative"];

function num(value: unknown, fallback: number, min = 0, max = 100) {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.min(max, Math.max(min, parsed));
}

export interface NormalizedRequest {
  engine: EngineMode;
  settings: Settings;
  source: { name: string; mime: string; width: number; height: number };
  crop: CropRect | null;
  upload: string | null;
  provider?: string;
}

export class ValidationError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
    this.name = "ValidationError";
  }
}

function normalizeCrop(value: unknown): CropRect | null {
  if (!value || typeof value !== "object") return null;
  const crop = value as Partial<CropRect>;
  const values = [crop.x, crop.y, crop.w, crop.h].map(Number);
  if (values.some((entry) => !Number.isFinite(entry))) return null;
  const [x, y, w, h] = values;
  if (w <= 0.02 || h <= 0.02) return null;
  return {
    x: Math.min(1, Math.max(0, x)),
    y: Math.min(1, Math.max(0, y)),
    w: Math.min(1, Math.max(0.02, w)),
    h: Math.min(1, Math.max(0.02, h)),
  };
}

export function normalizeRequest(body: unknown): NormalizedRequest {
  if (!body || typeof body !== "object") throw new ValidationError("Missing request body.");
  const payload = body as Partial<UpscaleRequest>;
  const source = payload.source;
  if (!source || typeof source !== "object") throw new ValidationError("Missing source image metadata.");

  const width = Math.round(Number(source.width));
  const height = Math.round(Number(source.height));
  if (!Number.isFinite(width) || !Number.isFinite(height) || width < 8 || height < 8) {
    throw new ValidationError("Source dimensions are invalid.");
  }
  if (width * height > 80_000_000) {
    throw new ValidationError("Source image is larger than 80 megapixels.");
  }

  const engine: EngineMode = ENGINES.includes(payload.engine as EngineMode)
    ? (payload.engine as EngineMode)
    : "faithful";

  const defaults = defaultSettings();
  const incoming = (payload.settings ?? {}) as Partial<Settings>;
  const target = incoming.target ?? defaults.target;
  const targetMode = TARGET_MODES.includes(target.mode) ? target.mode : "4k";

  const settings: Settings = {
    ...defaults,
    engine,
    target: {
      mode: targetMode,
      customW: Math.round(num(target.customW, 3840, 64, MAX_OUTPUT_EDGE)),
      customH: Math.round(num(target.customH, 2160, 64, MAX_OUTPUT_EDGE)),
      lock: Boolean(target.lock),
    },
    denoise: Math.round(num(incoming.denoise, defaults.denoise)),
    sharpen: Math.round(num(incoming.sharpen, defaults.sharpen)),
    decompress: Boolean(incoming.decompress),
    creativity: Math.round(num(incoming.creativity, defaults.creativity)),
    resemblance: Math.round(num(incoming.resemblance, defaults.resemblance)),
    hdr: Math.round(num(incoming.hdr, defaults.hdr)),
    fractality: Math.round(num(incoming.fractality, defaults.fractality)),
    prompt: typeof incoming.prompt === "string" ? incoming.prompt.slice(0, 600) : "",
    faceRecovery: Boolean(incoming.faceRecovery),
    faceStrength: Math.round(num(incoming.faceStrength, defaults.faceStrength)),
    preset: incoming.preset ?? defaults.preset,
  };

  const upload = typeof payload.upload === "string" && payload.upload.startsWith("data:image/") ? payload.upload : null;

  return {
    engine,
    settings,
    crop: normalizeCrop(payload.crop),
    source: {
      name: typeof source.name === "string" ? source.name.slice(0, 200) : "image",
      mime: typeof source.mime === "string" ? source.mime : "image/png",
      width,
      height,
    },
    upload,
    provider: typeof payload.provider === "string" ? payload.provider.slice(0, 32) : undefined,
  };
}

export function assertPlanWithinLimits(width: number, height: number) {
  if (width > MAX_OUTPUT_EDGE || height > MAX_OUTPUT_EDGE) {
    throw new ValidationError(`Output edge cannot exceed ${MAX_OUTPUT_EDGE}px.`);
  }
  if (width * height > MAX_OUTPUT_PIXELS) {
    throw new ValidationError("Requested output is too large for a single job.");
  }
}
