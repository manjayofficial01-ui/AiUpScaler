import type { FaceBox } from "./types";

/**
 * Heuristic face-region detector.
 *
 * Runs fully on-device against a downscaled copy (cheap, no model download, no
 * network). Skin chroma (YCbCr) is thresholded, connected components are scored,
 * then each blob is reduced to a face-shaped box around its widest upper row —
 * which keeps head-and-neck skin regions from becoming one giant box.
 *
 * Results drive the viewport face map and the face-recovery pass.
 */
export async function detectFaceCandidates(source: ImageBitmap | HTMLImageElement): Promise<FaceBox[]> {
  const width = source.width;
  const height = source.height;
  if (!width || !height) return [];

  const scale = Math.min(1, 320 / Math.max(width, height));
  const w = Math.max(16, Math.round(width * scale));
  const h = Math.max(16, Math.round(height * scale));

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return [];
  ctx.drawImage(source, 0, 0, w, h);

  let data: ImageData;
  try {
    data = ctx.getImageData(0, 0, w, h);
  } catch {
    return [];
  }

  const pixels = data.data;
  const skin = new Uint8Array(w * h);
  for (let i = 0, p = 0; i < pixels.length; i += 4, p += 1) {
    const r = pixels[i];
    const g = pixels[i + 1];
    const b = pixels[i + 2];
    const y = 0.299 * r + 0.587 * g + 0.114 * b;
    const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
    const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
    // Warmth (red over blue) separates living skin from neutral/warm-grey
    // backdrops, which otherwise merge into one giant blob.
    const warmth = (r - b) / Math.max(1, r);
    const isSkin =
      y > 55 &&
      y < 245 &&
      cb >= 76 &&
      cb <= 130 &&
      cr >= 132 &&
      cr <= 178 &&
      r > g &&
      g >= b - 4 &&
      r - b > 26 &&
      warmth > 0.16;
    if (isSkin) skin[p] = 1;
  }

  const visited = new Uint8Array(w * h);
  const stack: number[] = [];
  const boxes: FaceBox[] = [];
  const minArea = Math.max(30, w * h * 0.0025);
  const rowMin = new Int32Array(h).fill(w);
  const rowMax = new Int32Array(h).fill(-1);
  const touchedRows: number[] = [];

  for (let start = 0; start < skin.length; start += 1) {
    if (!skin[start] || visited[start]) continue;
    stack.length = 0;
    stack.push(start);
    visited[start] = 1;
    let minX = w;
    let maxX = 0;
    let minY = h;
    let maxY = 0;
    let area = 0;

    while (stack.length) {
      const index = stack.pop() as number;
      const x = index % w;
      const y = (index / w) | 0;
      area += 1;
      if (x < minX) minX = x;
      if (x > maxX) maxX = x;
      if (y < minY) minY = y;
      if (y > maxY) maxY = y;
      if (rowMax[y] < 0) touchedRows.push(y);
      if (x < rowMin[y]) rowMin[y] = x;
      if (x > rowMax[y]) rowMax[y] = x;

      const neighbours = [
        x > 0 ? index - 1 : -1,
        x < w - 1 ? index + 1 : -1,
        y > 0 ? index - w : -1,
        y < h - 1 ? index + w : -1,
      ];
      for (const next of neighbours) {
        if (next >= 0 && skin[next] && !visited[next]) {
          visited[next] = 1;
          stack.push(next);
        }
      }
    }

    const blobWidth = maxX - minX + 1;
    const blobHeight = maxY - minY + 1;
    const fill = area / (blobWidth * blobHeight);
    if (blobWidth * blobHeight > w * h * 0.55) continue;

    // A head/neck/chest blob is widest at the shoulders, so only sample the top
    // third — the cheek line — and anchor the box to the top of the skin region.
    const upperLimit = minY + blobHeight * 0.32;
    let widest = 0;
    let widestY = minY;
    let widestCentre = minX + blobWidth / 2;
    for (const row of touchedRows) {
      if (row > upperLimit) continue;
      const rowWidth = rowMax[row] - rowMin[row] + 1;
      if (rowWidth > widest) {
        widest = rowWidth;
        widestY = row;
        widestCentre = (rowMin[row] + rowMax[row]) / 2;
      }
    }

    for (const row of touchedRows) {
      rowMin[row] = w;
      rowMax[row] = -1;
    }
    touchedRows.length = 0;

    if (area < minArea || widest < Math.max(8, w * 0.05) || widest > w * 0.6) continue;
    if (fill < 0.3) continue;

    const boxW = widest;
    const boxH = Math.round(boxW * 1.34);
    const left = Math.round(widestCentre - boxW / 2);
    const top = minY;
    const clampedLeft = Math.max(0, Math.min(w - 1, left));
    const clampedTop = Math.max(0, Math.min(h - 1, top));
    const clampedW = Math.min(w - clampedLeft, boxW);
    const clampedH = Math.min(h - clampedTop, boxH);

    boxes.push({
      x: clampedLeft / w,
      y: clampedTop / h,
      w: clampedW / w,
      h: clampedH / h,
      score: Math.min(1, fill * 0.55 + Math.min(1, area / (w * h * 0.05)) * 0.45),
    });
  }

  const merged: FaceBox[] = [];
  for (const box of boxes.sort((a, b) => b.score - a.score)) {
    if (!merged.some((entry) => iou(entry, box) > 0.35)) merged.push(box);
  }

  return merged.slice(0, 8).map((box) => {
    const padX = box.w * 0.1;
    const padY = box.h * 0.08;
    const x = Math.max(0, box.x - padX);
    const y = Math.max(0, box.y - padY);
    return {
      x,
      y,
      w: Math.min(1 - x, box.w + padX * 2),
      h: Math.min(1 - y, box.h + padY * 2),
      score: box.score,
    };
  });
}

function iou(a: FaceBox, b: FaceBox) {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.w, b.x + b.w);
  const y2 = Math.min(a.y + a.h, b.y + b.h);
  const overlap = Math.max(0, x2 - x1) * Math.max(0, y2 - y1);
  const union = a.w * a.h + b.w * b.h - overlap;
  return union <= 0 ? 0 : overlap / union;
}
