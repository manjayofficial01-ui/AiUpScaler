import type { CropRect, ResolutionPlan, Settings, TargetConfig, TargetMode } from "./types";

/** Hard ceiling for a single output edge (browser canvas safety). */
export const MAX_OUTPUT_EDGE = 16384;
/** Browser memory ceiling — enforced by graceful clamping, never rejection. */
export const MAX_OUTPUT_PIXELS = 120_000_000;
export const FOUR_K_EDGE = 3840;

export const TARGET_LABELS: Record<TargetMode, string> = {
  "4k": "4K UHD",
  "2x": "2× Upscale",
  "4x": "4× Upscale",
  "8x": "8× Upscale",
  custom: "Custom",
};

function toEven(value: number) {
  const rounded = Math.max(2, Math.round(value));
  return rounded % 2 === 0 ? rounded : rounded + 1;
}

/** Rounds down to an even pixel count so a clamp can never overshoot a ceiling. */
function toEvenFloor(value: number) {
  const rounded = Math.max(2, Math.floor(value));
  return rounded % 2 === 0 ? rounded : rounded - 1;
}

export function pickModelScale(scale: number): number {
  if (!Number.isFinite(scale) || scale <= 1) return 1;
  if (scale <= 2) return 2;
  if (scale <= 4) return 4;
  return 8;
}

export function resolutionLabel(longEdge: number): string {
  if (longEdge >= 7680) return "8K";
  if (longEdge >= 3840) return "4K UHD";
  if (longEdge >= 2560) return "QHD";
  if (longEdge >= 1920) return "Full HD";
  return "HD";
}

export function cropDimensions(width: number, height: number, crop: CropRect | null) {
  if (!crop) return { width: Math.round(width), height: Math.round(height) };
  return {
    width: Math.max(16, Math.round(width * crop.w)),
    height: Math.max(16, Math.round(height * crop.h)),
  };
}

export interface PlanInput {
  width: number;
  height: number;
  target: TargetConfig;
}

/**
 * Smart 4K math.
 *
 * For `4k`: `scale = 3840 / max(w, h)` so the long edge lands on exactly 3840.
 * The engine runs at the nearest supported model multiplier and a final
 * high-quality resample pins the output to the exact target dimensions.
 */
export function planResolution({ width, height, target }: PlanInput): ResolutionPlan {
  const srcW = Math.max(1, Math.round(width));
  const srcH = Math.max(1, Math.round(height));
  const longEdge = Math.max(srcW, srcH);

  let scale: number;
  switch (target.mode) {
    case "4k":
      scale = FOUR_K_EDGE / longEdge;
      break;
    case "2x":
      scale = 2;
      break;
    case "4x":
      scale = 4;
      break;
    case "8x":
      scale = 8;
      break;
    case "custom":
      scale = Math.max((target.customW || srcW) / srcW, (target.customH || srcH) / srcH);
      break;
    default:
      scale = 1;
  }

  let outW: number;
  let outH: number;
  if (target.mode === "custom") {
    outW = toEven(target.customW || srcW);
    outH = toEven(target.customH || srcH);
  } else {
    outW = toEven(srcW * scale);
    outH = toEven(srcH * scale);
  }

  let clamped = false;
  const edge = Math.max(outW, outH);
  if (edge > MAX_OUTPUT_EDGE) {
    const factor = MAX_OUTPUT_EDGE / edge;
    outW = toEvenFloor(outW * factor);
    outH = toEvenFloor(outH * factor);
    clamped = true;
  }
  if (outW * outH > MAX_OUTPUT_PIXELS) {
    const factor = Math.sqrt(MAX_OUTPUT_PIXELS / (outW * outH));
    outW = toEvenFloor(outW * factor);
    outH = toEvenFloor(outH * factor);
    clamped = true;
  }
  // Belt and braces: the two clamps above are applied in sequence, so the
  // pixel clamp can re-break the edge ceiling by a pixel or two.
  while (Math.max(outW, outH) > MAX_OUTPUT_EDGE) {
    if (outW >= outH) outW -= 2;
    else outH -= 2;
  }

  const effectiveScale = Math.max(outW / srcW, outH / srcH);
  const modelScale = pickModelScale(effectiveScale);
  const modelW = Math.round(srcW * modelScale);
  const modelH = Math.round(srcH * modelScale);
  const finalResize = Math.abs(modelW - outW) > 1 || Math.abs(modelH - outH) > 1;

  return {
    sourceWidth: srcW,
    sourceHeight: srcH,
    width: outW,
    height: outH,
    scale: effectiveScale,
    modelScale,
    finalResize,
    clamped,
    label: resolutionLabel(Math.max(outW, outH)),
  };
}

export function planForImage(input: {
  width: number;
  height: number;
  crop: CropRect | null;
  settings: Settings;
}): ResolutionPlan {
  const dims = cropDimensions(input.width, input.height, input.crop);
  return planResolution({
    width: dims.width,
    height: dims.height,
    target: input.settings.target,
  });
}

/**
 * Client-side estimate. Remote providers add network latency on top, so this
 * is presented as an estimate rather than a promise.
 */
export function estimateDuration(plan: ResolutionPlan, settings: Settings): number {
  const mp = (plan.width * plan.height) / 1_000_000;
  const base = 700;
  const perMegapixel = settings.engine === "creative" ? 720 : 420;
  const detailLoad =
    (settings.denoise / 100) * 120 + (settings.sharpen / 100) * 80 + (settings.hdr / 100) * 260;
  const faceLoad = settings.faceRecovery ? 240 : 0;
  return Math.round(base + mp * perMegapixel + detailLoad + faceLoad);
}

export function aspectValue(aspect: string): number | null {
  switch (aspect) {
    case "1:1":
      return 1;
    case "4:5":
      return 4 / 5;
    case "3:2":
      return 3 / 2;
    case "16:9":
      return 16 / 9;
    case "9:16":
      return 9 / 16;
    default:
      return null;
  }
}

/** Largest centered crop of the given aspect inside the source frame. */
export function centeredCrop(width: number, height: number, aspect: string): CropRect | null {
  const ratio = aspectValue(aspect);
  if (!ratio) return null;
  const frame = width / height;
  if (frame > ratio) {
    const w = ratio / frame;
    return { x: (1 - w) / 2, y: 0, w, h: 1 };
  }
  const h = frame / ratio;
  return { x: 0, y: (1 - h) / 2, w: 1, h };
}

export function targetLabel(target: TargetConfig, plan: ResolutionPlan): string {
  if (target.mode === "4k") return `4K UHD (${FOUR_K_EDGE}px)`;
  if (target.mode === "custom") return `${plan.width} × ${plan.height}`;
  return TARGET_LABELS[target.mode];
}
