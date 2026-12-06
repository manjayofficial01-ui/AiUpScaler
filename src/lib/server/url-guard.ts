/**
 * Guards for URLs the server follows on behalf of a client.
 *
 * Provider responses are not trusted input: a compromised or misconfigured
 * endpoint can return any URL, and the server would then fetch it — sometimes
 * with a credential attached. Everything that ends up in `providerState` or is
 * streamed by `/api/upscale/:jobId/result` passes through here first.
 */

const DATA_IMAGE = /^data:image\/(png|jpeg|jpg|webp|avif);base64,/i;

/** Accepts only http(s) URLs and base64 image data URLs. */
export function safeResultUrl(value: unknown): string | null {
  if (typeof value !== "string" || !value) return null;
  if (DATA_IMAGE.test(value)) return value;

  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : null;
  } catch {
    return null;
  }
}

export function isImageContentType(value: string | null | undefined): boolean {
  if (!value) return false;
  const mime = value.split(";")[0]?.trim().toLowerCase() ?? "";
  return mime.startsWith("image/");
}

/** True when `candidate` is http(s) and shares protocol + host + port with `base`. */
export function sameOrigin(candidate: string, base: string): boolean {
  try {
    const a = new URL(candidate);
    const b = new URL(base);
    return a.protocol === b.protocol && a.host === b.host;
  } catch {
    return false;
  }
}
