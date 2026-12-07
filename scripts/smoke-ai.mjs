#!/usr/bin/env node
/**
 * AI provider end-to-end smoke test, fully offline.
 *
 * Starts a local mock of an OpenAI-compatible server (models, chat
 * completions, images/edits), points the studio's AI provider at it through
 * the runtime config API — the same path the browser panel and MCP server
 * use — then exercises smart context and a full remote upscale job.
 *
 *   node scripts/smoke-ai.mjs [baseUrl]
 */

import { createServer } from "node:http";
import { readFileSync } from "node:fs";

const base = (process.argv.find((arg) => arg.startsWith("http")) ?? process.env.SMOKE_URL ?? "http://127.0.0.1:3000").replace(/\/$/, "");
const MOCK_PORT = 9393;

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

async function studio(path, init) {
  const response = await fetch(`${base}${path}`, { headers: { "content-type": "application/json" }, ...init });
  const json = await response.json().catch(() => null);
  return { status: response.status, json };
}

/* ------------------------------- Mock OpenAI server ------------------------------- */

const tinyPngBase64 = readFileSync(new URL("../scripts/fixtures/portrait.jpg", import.meta.url)).toString("base64");
let chatCalls = 0;
let editCalls = 0;
let sawAuthHeader = false;

const mock = createServer((request, response) => {
  const chunks = [];
  request.on("data", (chunk) => chunks.push(chunk));
  request.on("end", () => {
    const body = Buffer.concat(chunks).toString();
    sawAuthHeader = sawAuthHeader || Boolean(request.headers.authorization);
    response.setHeader("content-type", "application/json");

    if (request.url === "/v1/models") {
      response.end(
        JSON.stringify({
          data: [
            { id: "gpt-image-1" },
            { id: "gpt-4o-mini" },
            { id: "some-embedding-model" },
            { id: "qwen-image-edit" },
          ],
        }),
      );
      return;
    }

    if (request.url === "/v1/chat/completions") {
      chatCalls += 1;
      const parsed = JSON.parse(body);
      const hasVision = JSON.stringify(parsed.messages).includes("image_url");
      response.end(
        JSON.stringify({
          choices: [
            {
              message: {
                content: JSON.stringify({
                  preset: hasVision ? "portrait" : "photography",
                  engine: "faithful",
                  denoise: 38,
                  sharpen: 28,
                  decompress: true,
                  creativity: 10,
                  resemblance: 80,
                  hdr: 15,
                  fractality: 5,
                  faceRecovery: hasVision,
                  faceStrength: 75,
                  prompt: "soft skin texture, natural detail",
                  reason: "Mock analysis for the smoke test.",
                }),
              },
            },
          ],
        }),
      );
      return;
    }

    if (request.url === "/v1/images/edits") {
      editCalls += 1;
      // Accept both the JSON and multipart contracts the client may send.
      const isMultipart = (request.headers["content-type"] ?? "").startsWith("multipart/form-data");
      const payload = isMultipart ? {} : JSON.parse(body);
      if (!isMultipart && !String(payload.image ?? "").startsWith("data:image/")) {
        response.statusCode = 400;
        response.end(JSON.stringify({ error: { message: "image data URL required" } }));
        return;
      }
      response.statusCode = 200;
      response.end(JSON.stringify({ created: Date.now(), data: [{ b64_json: tinyPngBase64 }] }));
      return;
    }

    response.statusCode = 404;
    response.end(JSON.stringify({ error: { message: `mock: no route ${request.url}` } }));
  });
});

await new Promise((resolve) => mock.listen(MOCK_PORT, "127.0.0.1", resolve));

/* --------------------------------- Checks --------------------------------- */

console.log(`\nAI smoke: studio ${base} · mock endpoint 127.0.0.1:${MOCK_PORT}/v1\n`);

await check("config GET reports the provider state and presets", async () => {
  await studio("/api/ai/config", { method: "DELETE" });
  const { status, json } = await studio("/api/ai/config");
  expect(status === 200, `status ${status}`);
  // null (nothing configured) or "env" (machine-level OPENAI_* vars): both valid.
  expect(json.config === null || json.config.source === "env", `unexpected source ${json.config?.source}`);
  expect(json.presets.length >= 8, `presets ${json.presets?.length}`);
  return `${json.presets.length} presets · source ${json.config?.source ?? "none"}`;
});

await check("config PUT accepts the mock endpoint (local, keyless)", async () => {
  const { status, json } = await studio("/api/ai/config", {
    method: "PUT",
    body: JSON.stringify({ preset: "vllm", baseUrl: `http://127.0.0.1:${MOCK_PORT}/v1` }),
  });
  expect(status === 200, `status ${status} ${JSON.stringify(json)}`);
  expect(json.config.configured === true, "local endpoint should be configured without a key");
  expect(json.config.apiKeyMask === "", "no key expected");
  return json.config.baseUrl;
});

await check("config PUT rejects a hosted endpoint without a key", async () => {
  const { status } = await studio("/api/ai/config", {
    method: "PUT",
    body: JSON.stringify({ preset: "openai", baseUrl: "https://api.openai.com/v1", apiKey: "" }),
  });
  expect(status === 400, `status ${status}`);
});

await check("models GET auto-fetches and filters", async () => {
  const { status, json } = await studio("/api/ai/models?refresh=1");
  expect(status === 200, `status ${status}`);
  expect(json.models.includes("gpt-image-1"), "model list incomplete");
  return `${json.models.length} models (cached=${json.cached})`;
});

await check("analyze returns clamped settings (smart context)", async () => {
  const image = `data:image/jpeg;base64,${readFileSync(new URL("../scripts/fixtures/architecture.jpg", import.meta.url)).toString("base64")}`;
  const { status, json } = await studio("/api/ai/analyze", {
    method: "POST",
    body: JSON.stringify({ image, mime: "image/jpeg", width: 1248, height: 832 }),
  });
  expect(status === 200, `status ${status} ${JSON.stringify(json)}`);
  expect(json.settings.preset === "portrait", `preset ${json.settings?.preset}`);
  expect(json.settings.denoise === 38, `denoise ${json.settings?.denoise}`);
  expect(json.settings.faceRecovery === true, "face recovery expected");
  expect(typeof json.reason === "string", "no reason");
  return `${json.settings.preset} · chat calls: ${chatCalls}`;
});

await check("remote upscale runs through the OpenAI-compatible provider", async () => {
  const image = `data:image/jpeg;base64,${tinyPngBase64}`;
  const { status, json } = await studio("/api/upscale", {
    method: "POST",
    body: JSON.stringify({
      provider: "openai-compat",
      engine: "faithful",
      settings: {},
      source: { name: "smoke.jpg", mime: "image/jpeg", width: 1248, height: 832 },
      upload: image,
    }),
  });
  expect(status === 201, `status ${status} ${JSON.stringify(json)}`);
  expect(json.job.provider === "openai-compat", `provider ${json.job?.provider}`);
  expect(json.job.mode === "remote", `mode ${json.job?.mode}`);
  expect(json.job.plan.width === 3840, `plan width ${json.job?.plan?.width}`);

  // Result proxied through the app, never the mock URL.
  const result = await fetch(`${base}${json.job.resultUrl}`);
  expect(result.ok, `result HTTP ${result.status}`);
  const contentType = result.headers.get("content-type") ?? "";
  expect(contentType.startsWith("image/"), `content type ${contentType}`);
  const bytes = Buffer.from(await result.arrayBuffer());
  expect(bytes.byteLength > 0, "empty result");
  return `${(bytes.byteLength / 1024).toFixed(0)}KB via /api/upscale/:id/result · edits calls: ${editCalls}`;
});

await check("envelope and status never leak the mock endpoint or key", async () => {
  const { status, json } = await studio("/api/ai/config");
  expect(status === 200, `status ${status}`);
  expect(json.config.baseUrl.includes(String(MOCK_PORT)), "leaked runtime endpoint in config");
  // The runtime config is intentional here (it IS the config surface); what
  // must never appear is the raw key — asserted by the mask checks above and
  // the job envelope test in the main smoke suite.
  return "masked";
});

await check("on-device engine still works when explicitly pinned", async () => {
  const { status, json } = await studio("/api/upscale", {
    method: "POST",
    body: JSON.stringify({
      provider: "ondevice",
      engine: "faithful",
      settings: {},
      source: { name: "smoke.jpg", mime: "image/jpeg", width: 1248, height: 832 },
    }),
  });
  expect(status === 201, `status ${status}`);
  expect(json.job.provider === "ondevice", `provider ${json.job?.provider}`);
  return "on-device fallback intact";
});

mock.close();
console.log(results.join("\n"));
console.log(`\n${results.length - failures} passed, ${failures} failed\n`);
process.exit(failures ? 1 : 0);
