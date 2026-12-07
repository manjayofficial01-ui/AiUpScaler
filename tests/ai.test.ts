import assert from "node:assert/strict";
import { test } from "node:test";
import {
  AI_ENDPOINT_PRESETS,
  AiConfigError,
  assertImagePayload,
  isLocalEndpoint,
  maskApiKey,
  normalizeAiConfig,
} from "../src/lib/ai/config.ts";
import {
  clearAiConfig,
  getAiConfig,
  getAiConfigSource,
  publicAiConfig,
  setAiConfig,
} from "../src/lib/server/ai-config.ts";
import { pickEditSize } from "../src/lib/server/providers/openai-compat.ts";

const KEY = "sk-test-abcdef123456";

test("endpoint presets cover hosted and local runtimes", () => {
  const ids = AI_ENDPOINT_PRESETS.map((preset) => preset.id);
  for (const expected of ["openai", "gemini", "openrouter", "groq", "together", "ollama", "lmstudio", "vllm", "custom"]) {
    assert.ok(ids.includes(expected), expected);
  }
  assert.equal(AI_ENDPOINT_PRESETS.length, new Set(ids).size, "preset ids must be unique");
});

test("normalizeAiConfig applies preset defaults", () => {
  const config = normalizeAiConfig({ preset: "openai", apiKey: KEY });
  assert.equal(config.baseUrl, "https://api.openai.com/v1");
  assert.equal(config.model, "gpt-image-1");
  assert.equal(config.apiKey, KEY);
});

test("normalizeAiConfig keeps a custom base URL and strips the trailing slash", () => {
  const config = normalizeAiConfig({ preset: "vllm", baseUrl: "http://127.0.0.1:9999/v1/", apiKey: "" });
  assert.equal(config.baseUrl, "http://127.0.0.1:9999/v1");
  assert.equal(config.preset, "vllm");
});

test("normalizeAiConfig supports the custom OpenAI-compatible preset", () => {
  // Hosted custom endpoint: key required.
  const hosted = normalizeAiConfig({
    preset: "custom",
    baseUrl: "https://ai.example.com/api/v1",
    apiKey: KEY,
    model: "my-upscaler",
  });
  assert.equal(hosted.preset, "custom");
  assert.equal(hosted.baseUrl, "https://ai.example.com/api/v1");
  assert.equal(hosted.model, "my-upscaler");
  // Local custom endpoint: key optional.
  const local = normalizeAiConfig({ preset: "custom", baseUrl: "127.0.0.1:8080/v1", apiKey: "" });
  assert.equal(local.baseUrl, "http://127.0.0.1:8080/v1");
  assert.equal(local.preset, "custom");
  // Missing base URL is a clear error, not a silent fallback.
  assert.throws(() => normalizeAiConfig({ preset: "custom", baseUrl: "", apiKey: KEY }), /base URL/i);
});

test("normalizeAiConfig accepts a scheme-less local URL", () => {
  const config = normalizeAiConfig({ preset: "ollama", baseUrl: "127.0.0.1:11434/v1" });
  assert.equal(config.baseUrl, "http://127.0.0.1:11434/v1");
});

test("normalizeAiConfig rejects bad URLs and keyless hosted endpoints", () => {
  assert.throws(() => normalizeAiConfig({ baseUrl: "not a url" }), AiConfigError);
  assert.throws(() => normalizeAiConfig({ preset: "openai", baseUrl: "https://api.openai.com/v1", apiKey: "" }), AiConfigError);
  // Local runtimes do not need a key.
  assert.doesNotThrow(() => normalizeAiConfig({ preset: "ollama", apiKey: "" }));
});

test("runtime config store: set, keep key on re-save, clear", () => {
  // Isolate from the machine's real OPENAI_* environment.
  const saved = { ...process.env };
  for (const name of Object.keys(process.env)) {
    if (name.startsWith("OPENAI")) delete process.env[name];
  }
  try {
    clearAiConfig();
    assert.equal(getAiConfig(), null);
    assert.equal(getAiConfigSource(), "none");

    setAiConfig({ preset: "openai", apiKey: KEY });
    assert.equal(getAiConfigSource(), "runtime");
    assert.equal(getAiConfig()?.apiKey, KEY);

    // Re-save with a blank key keeps the stored secret for the same endpoint.
    const resaved = setAiConfig({ preset: "openai", model: "gpt-image-1" });
    assert.equal(resaved.apiKey, KEY);
    assert.equal(resaved.model, "gpt-image-1");

    // A different endpoint without a key drops the old secret.
    const switched = setAiConfig({ preset: "ollama", baseUrl: "http://127.0.0.1:11434/v1" });
    assert.equal(switched.apiKey, "");

    clearAiConfig();
    assert.equal(getAiConfig(), null);
    assert.equal(getAiConfigSource(), "none");
  } finally {
    process.env = saved;
    clearAiConfig();
  }
});

test("env config is picked up as fallback and never leaks the raw key", () => {
  const saved = { ...process.env };
  process.env.OPENAI_BASE_URL = "https://api.openai.com/v1";
  process.env.OPENAI_API_KEY = "sk-env-secret-value-12345";
  try {
    clearAiConfig();
    assert.equal(getAiConfigSource(), "env");
    const config = getAiConfig();
    assert.ok(config);
    assert.equal(config.baseUrl, "https://api.openai.com/v1");
    const pub = publicAiConfig();
    assert.ok(pub && pub.source === "env");
    assert.equal(JSON.stringify(pub).includes("sk-env-secret-value"), false);
  } finally {
    process.env = saved;
    clearAiConfig();
  }
});

test("maskApiKey is short and hides the middle", () => {
  assert.equal(maskApiKey(""), "");
  assert.ok(maskApiKey(KEY).startsWith("sk-te"));
  assert.ok(maskApiKey(KEY).endsWith("3456"));
});

test("local endpoint detection", () => {
  assert.equal(isLocalEndpoint("http://127.0.0.1:11434/v1"), true);
  assert.equal(isLocalEndpoint("http://localhost:1234/v1"), true);
  assert.equal(isLocalEndpoint("https://api.openai.com/v1"), false);
});

test("assertImagePayload guards the vision/edits payloads", () => {
  assert.doesNotThrow(() => assertImagePayload("data:image/png;base64,AAAA"));
  assert.throws(() => assertImagePayload("https://example.com/a.png"), AiConfigError);
  // Shrink the env-tunable upload guard so the test stays cheap.
  process.env.LUMINA_MAX_UPLOAD_MB = "1";
  try {
    assert.throws(() => assertImagePayload(`data:image/png;base64,${"A".repeat(1_600_000)}`), AiConfigError);
  } finally {
    delete process.env.LUMINA_MAX_UPLOAD_MB;
  }
});

test("pickEditSize maps aspect to supported image sizes", () => {
  assert.equal(pickEditSize(1024, 1024), "1024x1024");
  assert.equal(pickEditSize(1920, 1080), "1536x1024");
  assert.equal(pickEditSize(1080, 1920), "1024x1536");
});
