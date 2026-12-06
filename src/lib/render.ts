"use client";

import { isFaceRecoveryActive } from "./presets";
import type { CropRect, FaceBox, Phase, ResolutionPlan, Settings } from "./types";
import { clamp, nextFrame } from "./utils";

const PHASE_ORDER: Phase[] = ["analyzing", "upscaling", "faces", "finalizing"];
const PHASE_WEIGHTS: Record<Phase, number> = {
  analyzing: 0.06,
  upscaling: 0.54,
  faces: 0.16,
  finalizing: 0.24,
};

const SMALL_RADIUS = 1;
const LARGE_RADIUS = 12;
const BAND_ROWS = 64;

export class RenderCanceledError extends Error {
  constructor() {
    super("Upscaling canceled.");
    this.name = "RenderCanceledError";
  }
}

export interface RenderProgress {
  phase: Phase;
  progress: number;
}

export interface RenderRequest {
  bitmap: ImageBitmap;
  crop: CropRect | null;
  settings: Settings;
  plan: ResolutionPlan;
  faces: FaceBox[];
  signal?: AbortSignal;
  onProgress?: (progress: RenderProgress) => void;
}

export interface RenderOutput {
  blob: Blob;
  width: number;
  height: number;
}

function ensureLive(signal?: AbortSignal) {
  if (signal?.aborted) throw new RenderCanceledError();
}

function createCanvas(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

function createReporter(request: RenderRequest) {
  return (phase: Phase, ratio: number) => {
    ensureLive(request.signal);
    const index = PHASE_ORDER.indexOf(phase);
    const before = PHASE_ORDER.slice(0, index).reduce((sum, entry) => sum + PHASE_WEIGHTS[entry], 0);
    const overall = before + PHASE_WEIGHTS[phase] * clamp(ratio, 0, 1);
    request.onProgress?.({ phase, progress: Math.round(overall * 100) });
  };
}

function hashString(text: string) {
  let hash = 2166136261;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function hash2i(x: number, y: number, seed: number) {
  let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ seed;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}

function smootherStep(t: number) {
  return t * t * (3 - 2 * t);
}

function valueNoise(x: number, y: number, seed: number) {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const fx = x - xi;
  const fy = y - yi;
  const a = hash2i(xi, yi, seed);
  const b = hash2i(xi + 1, yi, seed);
  const c = hash2i(xi, yi + 1, seed);
  const d = hash2i(xi + 1, yi + 1, seed);
  const u = smootherStep(fx);
  const v = smootherStep(fy);
  return (a * (1 - u) + b * u) * (1 - v) + (c * (1 - u) + d * u) * v;
}

function fbm(x: number, y: number, seed: number, octaves: number) {
  let amplitude = 0.55;
  let frequency = 1;
  let sum = 0;
  let norm = 0;
  for (let i = 0; i < octaves; i += 1) {
    sum += valueNoise(x * frequency, y * frequency, seed + i * 1013) * amplitude;
    norm += amplitude;
    amplitude *= 0.5;
    frequency *= 2;
  }
  return (sum / norm) * 2 - 1;
}

/** Horizontal box filter with a sliding window (O(1) per pixel). */
function horizontalBox(src: Uint8ClampedArray, width: number, y: number, radius: number, out: Float32Array) {
  const inv = 1 / (radius * 2 + 1);
  const rowStart = y * width;
  let r = 0;
  let g = 0;
  let b = 0;

  for (let d = -radius; d <= radius; d += 1) {
    const x = d < 0 ? 0 : d >= width ? width - 1 : d;
    const i = (rowStart + x) * 4;
    r += src[i];
    g += src[i + 1];
    b += src[i + 2];
  }
  out[0] = r * inv;
  out[1] = g * inv;
  out[2] = b * inv;

  for (let x = 1; x < width; x += 1) {
    const addX = x + radius >= width ? width - 1 : x + radius;
    const subX = x - radius - 1 < 0 ? 0 : x - radius - 1;
    const ia = (rowStart + addX) * 4;
    const is = (rowStart + subX) * 4;
    r += src[ia] - src[is];
    g += src[ia + 1] - src[is + 1];
    b += src[ia + 2] - src[is + 2];
    const o = x * 3;
    out[o] = r * inv;
    out[o + 1] = g * inv;
    out[o + 2] = b * inv;
  }
}

interface EffectConfig {
  settings: Settings;
  faces: FaceBox[];
  faceActive: boolean;
  seed: number;
  signal?: AbortSignal;
  onBand?: (ratio: number) => void;
}

async function applyEffects(image: ImageData, config: EffectConfig) {
  const { data, width, height } = image;
  const s = config.settings;
  const denoise = s.denoise / 100;
  const sharpen = s.sharpen / 100;
  const creative = s.engine === "creative";
  const creativity = s.creativity / 100;
  const resemblance = s.resemblance / 100;
  const hdr = s.hdr / 100;
  const fractality = s.fractality / 100;
  const faceActive = config.faceActive && config.faces.length > 0;
  const faceStrength = faceActive ? s.faceStrength / 100 : 0;
  const seed = config.seed | 0;

  const detailAmp = creative ? creativity * 52 * (1 - 0.78 * resemblance) * (0.45 + 0.55 * fractality) : 0;
  const grainAmp = creative ? creativity * 16 * fractality * (1 - 0.6 * resemblance) : 0;
  const hdrAmp = hdr * 1.15;
  const rowStride = width * 3;
  const bands = Math.ceil(height / BAND_ROWS);

  const facesPx = faceActive
    ? config.faces.map((face) => ({
        x0: Math.max(0, Math.floor(face.x * width)),
        x1: Math.min(width, Math.ceil((face.x + face.w) * width)),
        y0: Math.max(0, Math.floor(face.y * height)),
        y1: Math.min(height, Math.ceil((face.y + face.h) * height)),
      }))
    : [];

  for (let band = 0; band < bands; band += 1) {
    ensureLive(config.signal);
    const y0 = band * BAND_ROWS;
    const y1 = Math.min(height, y0 + BAND_ROWS);
    const top = Math.max(0, y0 - LARGE_RADIUS);
    const bottom = Math.min(height, y1 + LARGE_RADIUS);
    const rows = bottom - top;

    const smallBand = new Float32Array(rows * rowStride);
    const largeBand = new Float32Array(rows * rowStride);

    for (let y = top; y < bottom; y += 1) {
      const offset = (y - top) * rowStride;
      horizontalBox(data, width, y, SMALL_RADIUS, smallBand.subarray(offset, offset + rowStride));
      horizontalBox(data, width, y, LARGE_RADIUS, largeBand.subarray(offset, offset + rowStride));
    }

    const rowIndex = (y: number) => Math.min(rows - 1, Math.max(0, y - top));
    const sumSmall = new Float32Array(rowStride);
    const sumLarge = new Float32Array(rowStride);

    for (let k = -SMALL_RADIUS; k <= SMALL_RADIUS; k += 1) {
      const offset = rowIndex(y0 + k) * rowStride;
      for (let j = 0; j < rowStride; j += 1) sumSmall[j] += smallBand[offset + j];
    }
    for (let k = -LARGE_RADIUS; k <= LARGE_RADIUS; k += 1) {
      const offset = rowIndex(y0 + k) * rowStride;
      for (let j = 0; j < rowStride; j += 1) sumLarge[j] += largeBand[offset + j];
    }

    const invSmall = 1 / (SMALL_RADIUS * 2 + 1);
    const invLarge = 1 / (LARGE_RADIUS * 2 + 1);
    const faceMask = faceActive ? new Uint8Array(width) : null;

    for (let y = y0; y < y1; y += 1) {
      if (y > y0) {
        const addSmall = rowIndex(y + SMALL_RADIUS) * rowStride;
        const subSmall = rowIndex(y - SMALL_RADIUS - 1) * rowStride;
        const addLarge = rowIndex(y + LARGE_RADIUS) * rowStride;
        const subLarge = rowIndex(y - LARGE_RADIUS - 1) * rowStride;
        for (let j = 0; j < rowStride; j += 1) {
          sumSmall[j] += smallBand[addSmall + j] - smallBand[subSmall + j];
          sumLarge[j] += largeBand[addLarge + j] - largeBand[subLarge + j];
        }
      }

      if (faceMask) {
        faceMask.fill(0);
        for (const face of facesPx) {
          if (y >= face.y0 && y < face.y1) {
            for (let x = face.x0; x < face.x1; x += 1) faceMask[x] = 1;
          }
        }
      }

      const rowBase = y * width * 4;
      for (let x = 0; x < width; x += 1) {
        const i = rowBase + x * 4;
        const j = x * 3;
        const smallR = sumSmall[j] * invSmall;
        const smallG = sumSmall[j + 1] * invSmall;
        const largeG = sumLarge[j + 1] * invLarge;

        let micro = 0;
        let grain = 0;
        if (detailAmp > 0) {
          const structure = Math.min(1, Math.abs((data[i + 1] - largeG) / 40));
          const weight = 0.3 + 0.7 * (1 - structure);
          micro = fbm(x * 0.42 + 29, y * 0.42 + 13, seed, 3) * weight;
          if (grainAmp > 0) grain = (valueNoise(x * 0.92, y * 0.92, seed ^ 0x5f3a) * 2 - 1) * grainAmp;
        }

        const inFace = faceMask ? faceMask[x] === 1 : false;

        for (let c = 0; c < 3; c += 1) {
          const original = data[i + c];
          const small = c === 0 ? smallR : c === 1 ? smallG : sumSmall[j + 2] * invSmall;
          const hf = original - small;
          const flat = 1 - Math.min(1, Math.abs(hf) / 16);

          let value = original - hf * denoise * (0.3 + 0.7 * flat);

          if (s.decompress) {
            const weight = 0.55 * flat * denoise;
            value = value * (1 - weight) + small * weight;
          }

          if (sharpen > 0) value += (value - small) * sharpen * 1.6;
          if (hdrAmp > 0) {
            const large = c === 0 ? sumLarge[j] * invLarge : c === 1 ? largeG : sumLarge[j + 2] * invLarge;
            value += (original - large) * hdrAmp;
          }

          if (detailAmp > 0) value += micro * detailAmp * 0.42 + grain;

          if (inFace) {
            const softened = value * 0.4 + small * 0.6;
            value = value * (1 - 0.42 * faceStrength) + softened * (0.42 * faceStrength);
            value = 128 + (value - 128) * (1 + 0.07 * faceStrength);
          }

          data[i + c] = value < 0 ? 0 : value > 255 ? 255 : value;
        }
      }
    }

    config.onBand?.((band + 1) / bands);
    await nextFrame();
  }
}

async function progressiveResize(
  source: HTMLCanvasElement,
  targetWidth: number,
  targetHeight: number,
  report: (phase: Phase, ratio: number) => void,
  signal?: AbortSignal,
) {
  let current = source;
  let currentWidth = source.width;
  let currentHeight = source.height;
  let guard = 0;

  if (targetWidth > currentWidth || targetHeight > currentHeight) {
    while ((currentWidth < targetWidth || currentHeight < targetHeight) && guard < 7) {
      ensureLive(signal);
      const nextWidth = Math.min(targetWidth, Math.max(currentWidth + 1, Math.round(currentWidth * 2)));
      const nextHeight = Math.min(targetHeight, Math.max(currentHeight + 1, Math.round(currentHeight * 2)));
      if (nextWidth === currentWidth && nextHeight === currentHeight) break;
      const canvas = createCanvas(nextWidth, nextHeight);
      const ctx = canvas.getContext("2d");
      if (!ctx) break;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(current, 0, 0, currentWidth, currentHeight, 0, 0, nextWidth, nextHeight);
      current = canvas;
      currentWidth = nextWidth;
      currentHeight = nextHeight;
      guard += 1;
      report("upscaling", Math.min(0.85, guard / 7));
      await nextFrame();
    }
  } else {
    while ((currentWidth / 2 >= targetWidth || currentHeight / 2 >= targetHeight) && guard < 7) {
      ensureLive(signal);
      const nextWidth = Math.max(targetWidth, Math.round(currentWidth / 2));
      const nextHeight = Math.max(targetHeight, Math.round(currentHeight / 2));
      const canvas = createCanvas(nextWidth, nextHeight);
      const ctx = canvas.getContext("2d");
      if (!ctx) break;
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(current, 0, 0, currentWidth, currentHeight, 0, 0, nextWidth, nextHeight);
      current = canvas;
      currentWidth = nextWidth;
      currentHeight = nextHeight;
      guard += 1;
      report("upscaling", Math.min(0.85, guard / 7));
      await nextFrame();
    }
  }

  const output = createCanvas(targetWidth, targetHeight);
  const ctx = output.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas 2D context unavailable.");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(current, 0, 0, currentWidth, currentHeight, 0, 0, targetWidth, targetHeight);
  return output;
}

function encodePng(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error("Could not encode the upscaled image."));
    }, "image/png");
  });
}

export async function renderUpscaled(request: RenderRequest): Promise<RenderOutput> {
  const report = createReporter(request);
  const { bitmap, crop, plan } = request;

  report("analyzing", 0.1);
  const sourceX = crop ? Math.round(crop.x * bitmap.width) : 0;
  const sourceY = crop ? Math.round(crop.y * bitmap.height) : 0;
  const sourceWidth = Math.max(8, Math.round((crop ? crop.w : 1) * bitmap.width));
  const sourceHeight = Math.max(8, Math.round((crop ? crop.h : 1) * bitmap.height));

  const source = createCanvas(sourceWidth, sourceHeight);
  const sourceCtx = source.getContext("2d", { willReadFrequently: true });
  if (!sourceCtx) throw new Error("Canvas 2D context unavailable.");
  sourceCtx.imageSmoothingEnabled = true;
  sourceCtx.imageSmoothingQuality = "high";
  sourceCtx.drawImage(bitmap, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, sourceWidth, sourceHeight);
  ensureLive(request.signal);
  report("analyzing", 1);
  await nextFrame();

  const canvas = await progressiveResize(source, plan.width, plan.height, report, request.signal);
  ensureLive(request.signal);

  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("Canvas 2D context unavailable.");
  const imageData = ctx.getImageData(0, 0, plan.width, plan.height);

  const faceActive = isFaceRecoveryActive(request.settings);
  const faces = faceActive ? request.faces : [];

  report(faceActive ? "faces" : "upscaling", 0);
  await applyEffects(imageData, {
    settings: request.settings,
    faces,
    faceActive,
    seed: hashString(request.settings.prompt) ^ Math.round(request.settings.fractality * 977) ^ plan.modelScale,
    signal: request.signal,
    onBand: (ratio) => {
      if (faceActive) {
        if (ratio < 0.72) report("upscaling", ratio / 0.72);
        else report("faces", (ratio - 0.72) / 0.28);
      } else {
        report("upscaling", ratio);
      }
    },
  });

  ctx.putImageData(imageData, 0, 0);
  report("finalizing", 0.4);
  await nextFrame();

  const blob = await encodePng(canvas);
  report("finalizing", 1);

  return { blob, width: plan.width, height: plan.height };
}
