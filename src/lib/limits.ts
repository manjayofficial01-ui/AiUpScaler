/**
 * Shared format declarations for the browser and route handlers.
 *
 * There are no artificial product caps: no per-file size limit, no batch
 * count limit, and no format gate beyond what the browser can decode. The
 * renderer clamps output gracefully to browser canvas ceilings (see
 * `resolution.ts`). The remote-upload path carries a server stability guard
 * only (`LUMINA_MAX_UPLOAD_MB`, default 512 MB) — the on-device demo engine
 * never uploads the image at all.
 */

export const ALLOWED_MIME = [
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/avif",
  "image/gif",
  "image/bmp",
  "image/svg+xml",
  "image/tiff",
  "image/heic",
  "image/heif",
] as const;

export type AllowedMime = (typeof ALLOWED_MIME)[number];

export function isAllowedMime(value: unknown): value is AllowedMime {
  return typeof value === "string" && (ALLOWED_MIME as readonly string[]).includes(value);
}

/**
 * Remote-upload stability guard (server only). Tunable via LUMINA_MAX_UPLOAD_MB,
 * default 512 MB raw. The on-device engine never uploads, so it has no size
 * limit; this only bounds what a server will buffer for remote providers.
 */
export function uploadMbLimit(): number {
  const raw = typeof process !== "undefined" ? Number(process.env.LUMINA_MAX_UPLOAD_MB) : Number.NaN;
  return Number.isFinite(raw) && raw > 0 ? raw : 512;
}

/** A base64 data URL costs 4/3 of the raw byte size. */
export function uploadCharLimit(): number {
  return Math.ceil((uploadMbLimit() * 1048576 * 4) / 3);
}
