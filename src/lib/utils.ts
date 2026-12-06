import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

export function formatBytes(bytes: number) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatMegapixels(width: number, height: number) {
  const mp = (width * height) / 1_000_000;
  return `${mp >= 10 ? mp.toFixed(1) : mp.toFixed(2)} MP`;
}

export function formatDuration(ms: number) {
  if (ms < 1000) return `${Math.round(ms)}ms`;
  if (ms < 60_000) return `${(ms / 1000).toFixed(1)}s`;
  return `${Math.floor(ms / 60_000)}m ${Math.round((ms % 60_000) / 1000)}s`;
}

export function formatScale(scale: number) {
  if (!Number.isFinite(scale)) return "1×";
  return `${scale >= 10 ? scale.toFixed(0) : scale.toFixed(2).replace(/\.?0+$/, "")}×`;
}

export function sanitizeBaseName(name: string) {
  return (
    name
      .replace(/\.[^.]+$/, "")
      .replace(/[^\w\-. ]+/g, "")
      .trim()
      .replace(/\s+/g, "-")
      .slice(0, 64) || "ai-upscaler"
  );
}

export function wait(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

/**
 * Yield so progress paint + input stay responsive.
 *
 * requestAnimationFrame is paused entirely for hidden tabs in Chromium, which
 * would freeze the render pipeline mid-job whenever the user switches away —
 * so degrade to a timer when the document is hidden.
 */
export function nextFrame() {
  return new Promise<void>((resolve) => {
    if (typeof requestAnimationFrame === "function" && !document.hidden) {
      requestAnimationFrame(() => resolve());
    } else {
      setTimeout(resolve, 16);
    }
  });
}
