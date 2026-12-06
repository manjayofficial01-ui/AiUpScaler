import assert from "node:assert/strict";
import { test } from "node:test";
import {
  MAX_OUTPUT_EDGE,
  MAX_OUTPUT_PIXELS,
  centeredCrop,
  cropDimensions,
  estimateDuration,
  pickModelScale,
  planResolution,
} from "../src/lib/resolution.ts";
import { defaultSettings } from "../src/lib/presets.ts";
import type { TargetMode } from "../src/lib/types.ts";

const target = (mode: TargetMode, customW = 3840, customH = 2160) => ({ mode, customW, customH, lock: true });

test("4K mode lands the long edge on exactly 3840", () => {
  const plan = planResolution({ width: 960, height: 540, target: target("4k") });
  assert.equal(plan.width, 3840);
  assert.equal(plan.height, 2160);
  assert.equal(plan.modelScale, 4);
  assert.equal(plan.clamped, false);
  assert.equal(plan.label, "4K UHD");
});

test("4K mode downscales an oversized source", () => {
  const plan = planResolution({ width: 6000, height: 4000, target: target("4k") });
  assert.equal(plan.width, 3840);
  assert.equal(plan.height, 2560);
  assert.equal(plan.modelScale, 1);
});

test("outputs stay even and at least 2px", () => {
  for (const [w, h] of [[1001, 667], [17, 3], [640, 480]] as const) {
    const plan = planResolution({ width: w, height: h, target: target("4k") });
    assert.equal(plan.width % 2, 0);
    assert.equal(plan.height % 2, 0);
    assert.ok(plan.width >= 2 && plan.height >= 2);
  }
});

test("8x is clamped to the output ceiling and flagged", () => {
  const plan = planResolution({ width: 2000, height: 1500, target: target("8x") });
  assert.ok(Math.max(plan.width, plan.height) <= MAX_OUTPUT_EDGE);
  assert.ok(plan.width * plan.height <= MAX_OUTPUT_PIXELS);
  assert.equal(plan.clamped, true);
});

test("custom target uses the requested dimensions when they fit", () => {
  const plan = planResolution({ width: 1000, height: 1000, target: target("custom", 2000, 1000) });
  assert.equal(plan.width, 2000);
  assert.equal(plan.height, 1000);
});

test("an absurd custom target is clamped rather than rejected", () => {
  const plan = planResolution({ width: 500, height: 500, target: target("custom", 40000, 40000) });
  assert.ok(Math.max(plan.width, plan.height) <= MAX_OUTPUT_EDGE);
  assert.ok(plan.width * plan.height <= MAX_OUTPUT_PIXELS);
});

test("no plan ever exceeds the output ceilings", () => {
  const modes: TargetMode[] = ["4k", "2x", "4x", "8x", "custom"];
  for (const mode of modes) {
    for (const [w, h] of [[16, 16], [500, 500], [960, 540], [2000, 1500], [3000, 2000], [8000, 8000]] as const) {
      for (const [cw, ch] of [[3840, 2160], [40000, 40000], [8192, 8192], [1, 1]] as const) {
        const plan = planResolution({ width: w, height: h, target: target(mode, cw, ch) });
        const label = `${mode} ${w}x${h} -> ${cw}x${ch}`;
        assert.ok(Math.max(plan.width, plan.height) <= MAX_OUTPUT_EDGE, label);
        assert.ok(plan.width * plan.height <= MAX_OUTPUT_PIXELS, label);
        assert.equal(plan.width % 2, 0, label);
        assert.equal(plan.height % 2, 0, label);
        assert.ok(plan.width >= 2 && plan.height >= 2, label);
      }
    }
  }
});

test("pickModelScale snaps to the supported multipliers", () => {
  assert.equal(pickModelScale(0.5), 1);
  assert.equal(pickModelScale(1.4), 2);
  assert.equal(pickModelScale(3.2), 4);
  assert.equal(pickModelScale(9), 8);
  assert.equal(pickModelScale(Number.NaN), 1);
});

test("cropDimensions honours the normalized crop", () => {
  assert.deepEqual(cropDimensions(1000, 800, null), { width: 1000, height: 800 });
  assert.deepEqual(cropDimensions(1000, 800, { x: 0.25, y: 0.25, w: 0.5, h: 0.5 }), { width: 500, height: 400 });
  assert.deepEqual(cropDimensions(1000, 800, { x: 0, y: 0, w: 0.001, h: 0.001 }), { width: 16, height: 16 });
});

test("centeredCrop returns an in-frame region", () => {
  for (const aspect of ["1:1", "4:5", "3:2", "16:9", "9:16"]) {
    const crop = centeredCrop(1600, 900, aspect);
    assert.ok(crop, aspect);
    assert.ok(crop.x >= 0 && crop.y >= 0);
    assert.ok(crop.x + crop.w <= 1 + 1e-9);
    assert.ok(crop.y + crop.h <= 1 + 1e-9);
  }
  assert.equal(centeredCrop(100, 100, "bogus"), null);
});

test("duration estimates stay positive and grow with the workload", () => {
  const settings = defaultSettings();
  const small = planResolution({ width: 480, height: 320, target: target("2x") });
  const large = planResolution({ width: 1920, height: 1080, target: target("2x") });
  assert.ok(estimateDuration(small, settings) > 0);
  assert.ok(estimateDuration(large, settings) > estimateDuration(small, settings));
  assert.ok(
    estimateDuration(large, { ...settings, engine: "creative" }) > estimateDuration(large, settings),
  );
  assert.ok(
    estimateDuration(large, { ...settings, faceRecovery: true }) > estimateDuration(large, settings),
  );
});
