import { MAX_REQUEST_BYTES } from "@/lib/limits";
import { ValidationError } from "./validate";

/**
 * Reads a JSON body with a hard byte ceiling.
 *
 * `request.json()` buffers the whole body before anything can reject it, so an
 * oversized upload would be materialised in memory first. This checks the
 * declared length up front and still counts bytes while streaming, because
 * `content-length` is client-controlled and may be absent or wrong.
 */
export async function readJsonBody(request: Request, maxBytes = MAX_REQUEST_BYTES): Promise<unknown> {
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
