"use client";

import JSZip from "jszip";
import type { ExportFormat, ExportPrefs, ImageItem } from "./types";
import { sanitizeBaseName } from "./utils";

const MIME: Record<ExportFormat, string> = {
  png: "image/png",
  webp: "image/webp",
  jpg: "image/jpeg",
};

const EXT: Record<ExportFormat, string> = { png: "png", webp: "webp", jpg: "jpg" };

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i += 1) {
    crc ^= bytes[i];
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function writeU32(bytes: Uint8Array, offset: number, value: number) {
  bytes[offset] = (value >>> 24) & 0xff;
  bytes[offset + 1] = (value >>> 16) & 0xff;
  bytes[offset + 2] = (value >>> 8) & 0xff;
  bytes[offset + 3] = value & 0xff;
}

/** Inserts a pHYs chunk right after IHDR (3780 px/m ≈ 300 DPI). */
function pngWithDpi(bytes: Uint8Array, dpi: number): Uint8Array {
  if (bytes.length < 33 || bytes[1] !== 0x50 || bytes[2] !== 0x4e || bytes[3] !== 0x47) return bytes;
  const pixelsPerMetre = Math.round(dpi * 39.3700787);
  const chunk = new Uint8Array(21);
  writeU32(chunk, 0, 9);
  chunk.set([0x70, 0x48, 0x59, 0x73], 4); // "pHYs"
  writeU32(chunk, 8, pixelsPerMetre);
  writeU32(chunk, 12, pixelsPerMetre);
  chunk[16] = 1; // unit: metre
  writeU32(chunk, 17, crc32(chunk.subarray(4, 17)));

  const output = new Uint8Array(bytes.length + chunk.length);
  output.set(bytes.subarray(0, 33), 0);
  output.set(chunk, 33);
  output.set(bytes.subarray(33), 33 + chunk.length);
  return output;
}

/** Patches (or inserts) the JFIF APP0 density fields. */
function jpegWithDpi(bytes: Uint8Array, dpi: number): Uint8Array {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return bytes;

  let offset = 2;
  while (offset + 4 < bytes.length && bytes[offset] === 0xff) {
    const marker = bytes[offset + 1];
    if (marker === 0xda || marker === 0xd9) break; // start of scan / end of image
    const length = (bytes[offset + 2] << 8) | bytes[offset + 3];
    if (length < 2) break;

    const isJfif =
      marker === 0xe0 &&
      bytes[offset + 4] === 0x4a &&
      bytes[offset + 5] === 0x46 &&
      bytes[offset + 6] === 0x49 &&
      bytes[offset + 7] === 0x46;

    if (isJfif) {
      const copy = bytes.slice();
      copy[offset + 11] = 1; // units: dots per inch
      copy[offset + 12] = (dpi >> 8) & 0xff;
      copy[offset + 13] = dpi & 0xff;
      copy[offset + 14] = (dpi >> 8) & 0xff;
      copy[offset + 15] = dpi & 0xff;
      return copy;
    }
    offset += 2 + length;
  }

  const app0 = new Uint8Array([
    0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0x01, 0x01,
    (dpi >> 8) & 0xff, dpi & 0xff, (dpi >> 8) & 0xff, dpi & 0xff, 0x00, 0x00,
  ]);
  const output = new Uint8Array(bytes.length + app0.length);
  output.set(bytes.subarray(0, 2), 0);
  output.set(app0, 2);
  output.set(bytes.subarray(2), 2 + app0.length);
  return output;
}

export interface EncodedExport {
  blob: Blob;
  dpiApplied: boolean;
}

export async function encodeForExport(source: Blob, prefs: ExportPrefs): Promise<EncodedExport> {
  const mime = MIME[prefs.format];
  let base = source;

  const needsReencode = !(prefs.format === "png" && source.type === "image/png");
  if (needsReencode) {
    const bitmap = await createImageBitmap(source);
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Canvas 2D context unavailable.");
    if (prefs.format === "jpg") {
      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, canvas.width, canvas.height);
    }
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close();
    base = await new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(
        (blob) => (blob ? resolve(blob) : reject(new Error("Export encoding failed."))),
        mime,
        prefs.format === "png" ? undefined : Math.min(1, Math.max(0.3, prefs.quality / 100)),
      );
    });
  }

  let dpiApplied = false;
  if (prefs.dpi && (prefs.format === "png" || prefs.format === "jpg")) {
    const bytes = new Uint8Array(await base.arrayBuffer());
    const patched = prefs.format === "png" ? pngWithDpi(bytes, 300) : jpegWithDpi(bytes, 300);
    base = new Blob([patched as unknown as BlobPart], { type: mime });
    dpiApplied = true;
  }

  return { blob: base, dpiApplied };
}

export function exportFileName(
  name: string,
  width: number,
  height: number,
  prefs: ExportPrefs,
) {
  const base = sanitizeBaseName(name);
  const dpi = prefs.dpi && prefs.format !== "webp" ? "_300dpi" : "";
  return `${base}_${width}x${height}${dpi}.${EXT[prefs.format]}`;
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 6000);
}

export async function exportSingle(item: ImageItem, prefs: ExportPrefs) {
  if (!item.resultBlob) throw new Error("This image has not been upscaled yet.");
  const { blob, dpiApplied } = await encodeForExport(item.resultBlob, prefs);
  downloadBlob(
    blob,
    exportFileName(item.name, item.resultWidth ?? item.width, item.resultHeight ?? item.height, prefs),
  );
  return { dpiApplied, bytes: blob.size };
}

export async function exportBatch(
  items: ImageItem[],
  prefs: ExportPrefs,
  onProgress?: (percent: number, label: string) => void,
) {
  const done = items.filter((item) => item.resultBlob);
  if (!done.length) throw new Error("Nothing to export yet — upscale an image first.");

  const zip = new JSZip();
  const used = new Set<string>();

  for (let index = 0; index < done.length; index += 1) {
    const item = done[index];
    onProgress?.(Math.round((index / done.length) * 90), `Encoding ${item.name}`);
    const { blob } = await encodeForExport(item.resultBlob as Blob, prefs);
    let filename = exportFileName(item.name, item.resultWidth ?? item.width, item.resultHeight ?? item.height, prefs);
    if (used.has(filename)) {
      const dot = filename.lastIndexOf(".");
      filename = `${filename.slice(0, dot)}-${index + 1}${filename.slice(dot)}`;
    }
    used.add(filename);
    zip.file(filename, blob);
  }

  onProgress?.(92, "Writing archive");
  const archive = await zip.generateAsync(
    { type: "blob", compression: "DEFLATE", compressionOptions: { level: 6 } },
    (meta) => onProgress?.(92 + Math.round(meta.percent * 0.08), "Compressing"),
  );
  onProgress?.(100, "Ready");

  const stamp = new Date().toISOString().slice(0, 10);
  downloadBlob(archive, `Ai_UpScaler_${done.length}-images_${stamp}.zip`);
  return { count: done.length, bytes: archive.size };
}

export function formatSupportsDpi(format: ExportFormat) {
  return format === "png" || format === "jpg";
}
