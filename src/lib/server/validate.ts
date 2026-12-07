import { defaultSettings, PRESETS } from "@/lib/presets";
import { isAllowedMime, uploadMbLimit, uploadCharLimit } from "@/lib/limits";
import type { CropRect, EngineMode, PresetId, Settings, TargetMode, UpscaleRequest } from "@/lib/types";
import { MAX_OUTPUT_EDGE, MAX_OUTPUT_PIXELS } from "@/lib/resolution";

const TARGET_MODES: TargetMode[] = ["4k", "2x", "4x", "8x", "custom"];
const ENGINES: EngineMode[] = ["faithful", "creative"];
const PRESET_IDS = PRESETS.map((preset) => preset.id) as PresetId[];

const DATA_URL = /^data:(image\/[a-z0-9.+-]+);base64,/i;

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
  readonly status: number;

  constructor(message: string, status = 400) {
    super(message);
    this.name = "ValidationError";
    this.status = status;
  }
}

function normalizeCrop(value: unknown): CropRect | null {
  if (!value || typeof value !== "object") return null;
  const crop = value as Partial<CropRect>;
  const values = [crop.x, crop.y, crop.w, crop.h].map(Number);
  if (values.some((entry) => !Number.isFinite(entry))) return null;
  const [x, y, w, h] = values;
  if (w <= 0.02 || h <= 0.02) return null;
  const left = Math.min(1, Math.max(0, x));
  const top = Math.min(1, Math.max(0, y));
  // Keep the region inside the frame: the renderer and `cropDimensions` both
  // assume `x + w <= 1`, otherwise the source rect runs past the bitmap.
  return {
    x: left,
    y: top,
    w: Math.min(1 - left, Math.max(0.02, w)),
    h: Math.min(1 - top, Math.max(0.02, h)),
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
    preset: PRESET_IDS.includes(incoming.preset as PresetId) ? (incoming.preset as PresetId) : defaults.preset,
  };

  let upload: string | null = null;
  let uploadMime: string | null = null;
  if (typeof payload.upload === "string" && payload.upload) {
    const match = DATA_URL.exec(payload.upload);
    if (!match) throw new ValidationError("Upload must be a base64 image data URL.");
    if (payload.upload.length > uploadCharLimit()) {
      throw new ValidationError(
        `Remote uploads are capped at ${uploadMbLimit()}MB by the server stability guard (LUMINA_MAX_UPLOAD_MB). On-device jobs have no size limit.`,
        413,
      );
    }
    upload = payload.upload;
    uploadMime = match[1].toLowerCase();
  }

  // The data URL is authoritative when present; otherwise fall back to the
  // declared type and never forward a type outside the supported set.
  const declaredMime = isAllowedMime(source.mime) ? source.mime : "image/png";
  const mime = uploadMime && isAllowedMime(uploadMime) ? uploadMime : declaredMime;

  return {
    engine,
    settings,
    crop: normalizeCrop(payload.crop),
    source: {
      name: typeof source.name === "string" ? source.name.slice(0, 200) : "image",
      mime,
      width,
      height,
    },
    upload,
    provider: typeof payload.provider === "string" ? payload.provider.slice(0, 32) : undefined,
  };
}

/**
 * Server-side stability guard for the *remote* upload path only (see
 * `limits.ts`). On-device jobs have no size limit.
 */
export function assertPlanWithinLimits(width: number, height: number) {
  if (width > MAX_OUTPUT_EDGE || height > MAX_OUTPUT_EDGE) {
    throw new ValidationError(`Output edge cannot exceed ${MAX_OUTPUT_EDGE}px.`);
  }
  if (width * height > MAX_OUTPUT_PIXELS) {
    throw new ValidationError("Requested output is too large for a single job.");
  }
}
