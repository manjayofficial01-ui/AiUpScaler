import { uploadCharLimit } from "@/lib/limits";
import { ValidationError } from "./validate";

/**
 * Default request ceiling, aligned with the remote-upload stability guard in
 * `validate.ts` (LUMINA_MAX_UPLOAD_MB, default 512 MB raw → 4/3 as base64,
 * plus 1 MB of JSON envelope slack). On-device jobs never hit this — they
 * send no image data.
 */
export function defaultRequestCeiling(): number {
  return uploadCharLimit() + 1048576;
}

/**
 * Reads a JSON body with a hard byte ceiling.
 *
 * `request.json()` buffers the whole body before anything can reject it, so an
 * oversized upload would be materialised in memory first. This checks the
 * declared length up front and still counts bytes while streaming, because
 * `content-length` is client-controlled and may be absent or wrong.
 */
export async function readJsonBody(request: Request, maxBytes = uploadCharLimit() + 1048576): Promise<unknown> {
  const declared = Number(request.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > maxBytes) {
    throw new ValidationError("Request body is too large.", 413);
  }

  const stream = request.body;
  if (!stream) return null;

  const reader = stream.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value) continue;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw new ValidationError("Request body is too large.", 413);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }

  if (!total) return null;

  const text = new TextDecoder().decode(chunks.length === 1 ? chunks[0] : concat(chunks, total));
  try {
    return JSON.parse(text) as unknown;
  } catch {
    return null;
  }
}

function concat(chunks: Uint8Array[], total: number): Uint8Array {
  const output = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    output.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return output;
}
