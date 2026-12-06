/**
 * Limits shared by the browser and the route handlers.
 *
 * Single source of truth: the client uses them to pre-filter files and the
 * server uses them to enforce the same ceilings on untrusted requests.
 */

export const MAX_FILE_BYTES = 25 * 1024 * 1024;
export const MAX_IMAGES = 24;
export const MAX_SOURCE_PIXELS = 80_000_000;

export const ALLOWED_MIME = ["image/png", "image/jpeg", "image/webp", "image/avif"] as const;

export type AllowedMime = (typeof ALLOWED_MIME)[number];

export function isAllowedMime(value: unknown): value is AllowedMime {
  return typeof value === "string" && (ALLOWED_MIME as readonly string[]).includes(value);
}

/** base64 inflates payloads by 4/3; allow the data-URL prefix on top. */
export const MAX_UPLOAD_CHARS = Math.ceil(MAX_FILE_BYTES * 4 / 3) + 4096;

/** Upload plus the JSON envelope around it. */
export const MAX_REQUEST_BYTES = MAX_UPLOAD_CHARS + 256 * 1024;
