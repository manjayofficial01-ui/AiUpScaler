import { readFileSync } from "node:fs";

/**
 * Parse PNG / JPEG / WebP dimensions without dependencies.
 * WebP covers VP8X (extended), VP8L (lossless) and VP8 (lossy).
 * Anything unparseable falls back to a conservative estimate.
 */
export function imageDimensions(filePath) {
  try {
    const buffer = readFileSync(filePath);
    if (buffer.length > 24 && buffer.readUInt32BE(12) === 0x49484452) {
      return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
    }
    if (
      buffer.length >= 30 &&
      buffer.toString("ascii", 0, 4) === "RIFF" &&
      buffer.toString("ascii", 8, 12) === "WEBP"
    ) {
      let offset = 12;
      while (offset + 8 <= buffer.length) {
        const chunk = buffer.toString("ascii", offset, offset + 4);
        const size = buffer.readUInt32LE(offset + 4);
        const data = offset + 8;
        if (chunk === "VP8X" && size >= 10 && data + 10 <= buffer.length) {
          return {
            width: 1 + buffer.readUIntLE(data + 4, 3),
            height: 1 + buffer.readUIntLE(data + 7, 3),
          };
        }
        if (chunk === "VP8L" && size >= 5 && data + 5 <= buffer.length) {
          const b0 = buffer[data + 1];
          const b1 = buffer[data + 2];
          const b2 = buffer[data + 3];
          const b3 = buffer[data + 4];
          return {
            width: 1 + (((b1 & 0x3f) << 8) | b0),
            height: 1 + (((b3 & 0x0f) << 10) | (b2 << 2) | ((b1 & 0xc0) >> 6)),
          };
        }
        if (
          chunk === "VP8 " &&
          size >= 10 &&
          data + 10 <= buffer.length &&
          buffer[data + 3] === 0x9d &&
          buffer[data + 4] === 0x01 &&
          buffer[data + 5] === 0x2a
        ) {
          return {
            width: buffer.readUInt16LE(data + 6) & 0x3fff,
            height: buffer.readUInt16LE(data + 8) & 0x3fff,
          };
        }
        offset = data + size + (size & 1);
      }
    }
    if (buffer[0] === 0xff && buffer[1] === 0xd8) {
      let offset = 2;
      while (offset + 9 < buffer.length) {
        if (buffer[offset] !== 0xff) {
          offset += 1;
          continue;
        }
        const marker = buffer[offset + 1];
        const length = buffer.readUInt16BE(offset + 2);
        if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
          return { height: buffer.readUInt16BE(offset + 5), width: buffer.readUInt16BE(offset + 7) };
        }
        offset += 2 + length;
      }
    }
  } catch {
    // fall through
  }
  return { width: 1024, height: 1024 };
}
