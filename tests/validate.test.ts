import assert from "node:assert/strict";
import { test } from "node:test";
import { uploadCharLimit } from "../src/lib/limits.ts";
import { ValidationError, assertPlanWithinLimits, normalizeRequest } from "../src/lib/server/validate.ts";

const base = {
  engine: "faithful",
  settings: {},
  source: { name: "shot.jpg", mime: "image/jpeg", width: 1248, height: 832 },
};

function rejects(fn: () => unknown, status: number, message?: RegExp) {
  try {
    fn();
  } catch (error) {
    assert.ok(error instanceof ValidationError, `expected ValidationError, got ${String(error)}`);
    assert.equal(error.status, status);
    if (message) assert.match(error.message, message);
    return;
  }
  assert.fail("expected the call to throw");
}

test("applies defaults for an empty settings object", () => {
  const input = normalizeRequest(base);
  assert.equal(input.engine, "faithful");
  assert.equal(input.settings.preset, "photography");
  assert.equal(input.settings.target.mode, "4k");
  assert.equal(input.settings.denoise, 22);
  assert.equal(input.upload, null);
  assert.equal(input.crop, null);
});

test("rejects a missing or non-object body", () => {
  rejects(() => normalizeRequest(null), 400);
  rejects(() => normalizeRequest("nope"), 400);
  rejects(() => normalizeRequest({}), 400, /source/i);
});

test("rejects impossible source dimensions", () => {
  rejects(() => normalizeRequest({ ...base, source: { ...base.source, width: 4, height: 4 } }), 400);
  rejects(() => normalizeRequest({ ...base, source: { ...base.source, width: Number.NaN } }), 400);
});

test("clamps numeric settings into range", () => {
  const input = normalizeRequest({
    ...base,
    settings: { denoise: 9000, sharpen: -50, creativity: "abc", prompt: "x".repeat(900) },
  });
  assert.equal(input.settings.denoise, 100);
  assert.equal(input.settings.sharpen, 0);
  assert.equal(input.settings.creativity, 25);
  assert.equal(input.settings.prompt.length, 600);
});

test("falls back for unknown engine, target mode and preset", () => {
  const input = normalizeRequest({
    ...base,
    engine: "hallucinate",
    settings: { preset: "../../etc/passwd", target: { mode: "9000x", customW: 1e9, customH: -4 } },
  });
  assert.equal(input.engine, "faithful");
  assert.equal(input.settings.preset, "photography");
  assert.equal(input.settings.target.mode, "4k");
  assert.ok(input.settings.target.customW <= 16384);
  assert.ok(input.settings.target.customH >= 64);
});

test("keeps a known preset", () => {
  const input = normalizeRequest({ ...base, settings: { preset: "restoration" } });
  assert.equal(input.settings.preset, "restoration");
});

test("normalizes an unknown declared mime and prefers the data URL", () => {
  assert.equal(normalizeRequest({ ...base, source: { ...base.source, mime: "text/html" } }).source.mime, "image/png");

  const withUpload = normalizeRequest({
    ...base,
    source: { ...base.source, mime: "application/octet-stream" },
    upload: "data:image/webp;base64,AAAA",
  });
  assert.equal(withUpload.source.mime, "image/webp");
});

test("rejects an upload that is not a base64 image data URL", () => {
  rejects(() => normalizeRequest({ ...base, upload: "https://example.com/a.png" }), 400, /data URL/i);
  rejects(() => normalizeRequest({ ...base, upload: "data:text/html;base64,PHNjcmlwdD4=" }), 400, /data URL/i);
});

test("rejects an oversized remote upload with 413", () => {
  // The guard is env-tunable (LUMINA_MAX_UPLOAD_MB); shrink it so the test
  // stays cheap instead of allocating a 512MB string.
  process.env.LUMINA_MAX_UPLOAD_MB = "1";
  try {
    const upload = `data:image/png;base64,${"A".repeat(Math.ceil((1048576 * 4) / 3) + 16)}`;
    rejects(() => normalizeRequest({ ...base, upload }), 413, /stability guard/i);
  } finally {
    delete process.env.LUMINA_MAX_UPLOAD_MB;
  }
});

test("keeps the crop inside the frame", () => {
  const input = normalizeRequest({ ...base, crop: { x: 0.9, y: 0.5, w: 1, h: 1 } });
  assert.ok(input.crop);
  assert.ok(Math.abs(input.crop.x + input.crop.w - 1) < 1e-9);
  assert.ok(Math.abs(input.crop.y + input.crop.h - 1) < 1e-9);
});

test("drops degenerate crops", () => {
  assert.equal(normalizeRequest({ ...base, crop: { x: 0, y: 0, w: 0.001, h: 1 } }).crop, null);
  assert.equal(normalizeRequest({ ...base, crop: { x: "a", y: 0, w: 1, h: 1 } }).crop, null);
  assert.equal(normalizeRequest({ ...base, crop: 42 }).crop, null);
});

test("truncates the source name", () => {
  const input = normalizeRequest({ ...base, source: { ...base.source, name: "n".repeat(500) } });
  assert.equal(input.source.name.length, 200);
});

test("assertPlanWithinLimits guards the output ceiling", () => {
  assert.doesNotThrow(() => assertPlanWithinLimits(3840, 2160));
  rejects(() => assertPlanWithinLimits(20000, 100), 400, /edge/i);
  rejects(() => assertPlanWithinLimits(16000, 8000), 400, /too large/i);
  assert.doesNotThrow(() => assertPlanWithinLimits(12000, 9000));
});
