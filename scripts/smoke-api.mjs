#!/usr/bin/env node
/**
 * API contract smoke test.
 *
 * Runs against an already-running server (npm run dev / npm start) and checks
 * the route-handler contract end to end: happy path, validation, job lifecycle
 * and the defensive responses added by the hardening pass.
 *
 *   node scripts/smoke-api.mjs [baseUrl]
 *   SMOKE_URL=http://127.0.0.1:3000 node scripts/smoke-api.mjs
 *   node scripts/smoke-api.mjs --heavy     # adds the ~34MB upload acceptance check
 */

const base = (process.argv.find((arg) => arg.startsWith("http")) ?? process.env.SMOKE_URL ?? "http://127.0.0.1:3000").replace(/\/$/, "");
const heavy = process.argv.includes("--heavy");

const results = [];
let failures = 0;

async function check(name, fn) {
  try {
    const detail = await fn();
    results.push(`  ok   ${name}${detail ? ` — ${detail}` : ""}`);
  } catch (error) {
    failures += 1;
    results.push(`  FAIL ${name}\n       ${error instanceof Error ? error.message : String(error)}`);
  }
}

function expect(condition, message) {
  if (!condition) throw new Error(message);
}

async function call(path, init) {
  const response = await fetch(`${base}${path}`, init);
  const text = await response.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  return { status: response.status, json, headers: response.headers };
}

const post = (body) =>
  call("/api/upscale", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

const source = { name: "shot.jpg", mime: "image/jpeg", width: 1248, height: 832 };

console.log(`\nSmoke: ${base}\n`);

let jobId = null;

await check("GET /api/upscale returns the provider catalog and limits", async () => {
  const { status, json, headers } = await call("/api/upscale");
  expect(status === 200, `status ${status}`);
  expect(headers.get("cache-control") === "no-store", "missing no-store");
  expect(Array.isArray(json?.providers) && json.providers.length > 0, "no providers");
  expect(json?.limits?.maxEdge === 16384, "unexpected maxEdge");
  expect(Array.isArray(json?.limits?.allowedMime) && json.limits.allowedMime.includes("image/png"), "allowedMime");
  return `default=${json.defaultProvider}, providers=${json.providers.length}`;
});

await check("POST creates an on-device job with an exact 4K plan", async () => {
  const { status, json } = await post({ provider: "ondevice", engine: "faithful", settings: {}, source });
  expect(status === 201, `status ${status} ${JSON.stringify(json)}`);
  expect(json?.job?.mode === "client", `mode ${json?.job?.mode}`);
  expect(json.job.plan.width === 3840 && json.job.plan.height === 2560, `plan ${json.job.plan.width}x${json.job.plan.height}`);
  expect(json.job.status === "processing", `status ${json.job.status}`);
  jobId = json.job.id;
  return `${json.job.plan.width}x${json.job.plan.height} via ${json.job.provider}`;
});

await check("POST honours a crop when planning", async () => {
  const { status, json } = await post({
    provider: "ondevice",
    engine: "faithful",
    settings: {},
    source,
    crop: { x: 0.25, y: 0.25, w: 0.5, h: 0.5 },
  });
  expect(status === 201, `status ${status}`);
  expect(json.job.plan.sourceWidth === 624 && json.job.plan.sourceHeight === 416, "crop not applied");
  expect(json.job.plan.width === 3840, `plan ${json.job.plan.width}`);
  return `${json.job.plan.sourceWidth}x${json.job.plan.sourceHeight} -> ${json.job.plan.width}x${json.job.plan.height}`;
});

await check("POST falls back for unknown preset, engine and provider", async () => {
  const { status, json } = await post({
    engine: "hallucinate",
    provider: "does-not-exist",
    settings: { preset: "../etc/passwd", denoise: 9999 },
    source,
  });
  expect(status === 201, `status ${status}`);
  expect(json.job.provider === "ondevice", `provider ${json.job.provider}`);
  return `provider=${json.job.provider}`;
});

await check("POST clamps an 8x request instead of rejecting it", async () => {
  const { status, json } = await post({
    provider: "ondevice",
    engine: "faithful",
    settings: { target: { mode: "8x", customW: 3840, customH: 2160, lock: true } },
    source: { ...source, width: 2000, height: 1500 },
  });
  expect(status === 201, `status ${status} ${JSON.stringify(json)}`);
  const plan = json.job.plan;
  expect(Math.max(plan.width, plan.height) <= 16384, `edge ${plan.width}x${plan.height}`);
  expect(plan.width * plan.height <= 120_000_000, `pixels ${plan.width * plan.height}`);
  expect(plan.clamped === true, "clamped flag not set");
  return `${plan.width}x${plan.height}`;
});

await check("POST rejects a missing source", async () => {
  const { status, json } = await post({ engine: "faithful", settings: {} });
  expect(status === 400, `status ${status}`);
  expect(typeof json?.error === "string", "no error message");
  return json.error;
});

await check("POST rejects malformed JSON", async () => {
  const { status } = await post("{not json");
  expect(status === 400, `status ${status}`);
});

await check("POST rejects impossible dimensions", async () => {
  const { status } = await post({ engine: "faithful", settings: {}, source: { ...source, width: 2, height: 2 } });
  expect(status === 400, `status ${status}`);
});

await check("POST rejects a non-image upload", async () => {
  const { status } = await post({ engine: "faithful", settings: {}, source, upload: "data:text/html;base64,PHNjcmlwdD4=" });
  expect(status === 400, `status ${status}`);
});

await check("GET /api/upscale/:jobId returns the job", async () => {
  const { status, json } = await call(`/api/upscale/${jobId}`);
  expect(status === 200, `status ${status}`);
  expect(json?.job?.id === jobId, "wrong job");
  expect("providerState" in json.job === false, "leaked providerState");
  expect("externalId" in json.job === false, "leaked externalId");
});

await check("GET /api/upscale/:jobId 404s for an unknown id", async () => {
  const { status } = await call("/api/upscale/00000000-0000-0000-0000-000000000000");
  expect(status === 404, `status ${status}`);
});

await check("PATCH records completion for an on-device job", async () => {
  const { status, json } = await call(`/api/upscale/${jobId}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ status: "done", durationMs: 1234 }),
  });
  expect(status === 200, `status ${status}`);
  expect(json?.job?.status === "done", `status ${json?.job?.status}`);
});

await check("PATCH refuses to rewrite a finished job", async () => {
  const { status } = await call(`/api/upscale/${jobId}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ status: "error" }),
  });
  expect(status === 409, `status ${status}`);
});

await check("PATCH rejects an invalid status", async () => {
  const fresh = await post({ provider: "ondevice", engine: "faithful", settings: {}, source });
  expect(fresh.status === 201, `setup status ${fresh.status}`);
  const { status } = await call(`/api/upscale/${fresh.json.job.id}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ status: "processing" }),
  });
  expect(status === 400, `status ${status}`);
});

await check("DELETE reports a finished job as not cancelable", async () => {
  const { status, json } = await call(`/api/upscale/${jobId}`, { method: "DELETE" });
  expect(status === 200, `status ${status}`);
  expect(json?.canceled === false, `canceled ${json?.canceled}`);
});

await check("DELETE cancels a live job", async () => {
  const created = await post({ provider: "ondevice", engine: "faithful", settings: {}, source });
  const id = created.json.job.id;
  const { status, json } = await call(`/api/upscale/${id}`, { method: "DELETE" });
  expect(status === 200, `status ${status}`);
  expect(json?.canceled === true, `canceled ${json?.canceled}`);
});

await check("GET result 409s for a job with no provider output", async () => {
  const { status } = await call(`/api/upscale/${jobId}/result`);
  expect(status === 409, `status ${status}`);
});

if (heavy) {
  // There is no product-side file cap anymore; the on-device engine accepts
  // any decodable image. A ~34MB upload must now be *accepted* (pinned to the
  // demo provider so no remote call is attempted).
  await check("POST accepts a large upload without an artificial cap", async () => {
    const upload = `data:image/png;base64,${"A".repeat(Math.ceil(25 * 1024 * 1024 * 4 / 3) + 8192)}`;
    const { status, body } = await post({ engine: "faithful", settings: {}, source, upload, provider: "ondevice" });
    expect(status === 201, `status ${status} ${JSON.stringify(body)}`);
  });
} else {
  results.push("  skip large-upload acceptance check (pass --heavy)");
}

console.log(results.join("\n"));
console.log(`\n${results.length - failures} passed, ${failures} failed\n`);
process.exit(failures ? 1 : 0);
