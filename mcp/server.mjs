#!/usr/bin/env node
/**
 * Ai_UpScaler MCP server (stdio, zero dependencies).
 *
 * Lets any MCP-capable IDE or assistant (ZCode, Qoder, WorkBuddy, Antigravity,
 * MiniMax, AutoClaw, VS Code, Cursor, Claude Desktop, Windsurf…) drive a
 * running Ai_UpScaler studio: inspect providers, configure the
 * OpenAI-compatible AI provider, fetch models, run smart-context analysis,
 * and upscale images end to end.
 *
 * Tools talk to the Ai_UpScaler HTTP API (default http://127.0.0.1:3000,
 * override with AI_UPSCALER_URL or the legacy LUMINA_URL). Start the studio
 * first: npm run dev / npm start.
 *
 * One-command registration for all supported IDEs:
 *   node mcp/install.mjs
 * Per-IDE paths and a generic JSON snippet: mcp/README.md
 */

import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const LUMINA_URL = (process.env.AI_UPSCALER_URL || process.env.LUMINA_URL || "http://127.0.0.1:3000").replace(/\/$/, "");
const POLL_INTERVAL_MS = 1000;
const POLL_TIMEOUT_MS = 1000 * 60 * 10;
const PROTOCOL_VERSION = "2024-11-05";

const SERVER_INFO = { name: "ai-upscaler", version: "1.3.1" };

/* ---------------------------------- MCP plumbing ---------------------------------- */

function send(message) {
  process.stdout.write(`${JSON.stringify(message)}\n`);
}

function result(id, value) {
  send({ jsonrpc: "2.0", id, result: value });
}

function error(id, code, message) {
  send({ jsonrpc: "2.0", id, error: { code, message } });
}

function toolError(id, message) {
  result(id, { content: [{ type: "text", text: message }], isError: true });
}

function toolText(id, text) {
  result(id, { content: [{ type: "text", text }] });
}

/* ---------------------------------- HTTP helpers ---------------------------------- */

async function api(path, init = {}) {
  const response = await fetch(`${LUMINA_URL}${path}`, {
    ...init,
    headers: { "content-type": "application/json", ...(init.headers ?? {}) },
  });
  const text = await response.text();
  let json = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = null;
  }
  if (!response.ok) {
    throw new Error(json?.error ?? `HTTP ${response.status} on ${path}`);
  }
  return json;
}

const EXT_MIME = new Map([
  [".png", "image/png"],
  [".jpg", "image/jpeg"],
  [".jpeg", "image/jpeg"],
  [".webp", "image/webp"],
  [".avif", "image/avif"],
]);

function loadImageDataUrl(imagePath) {
  const resolved = path.resolve(imagePath);
  const mime = EXT_MIME.get(path.extname(resolved).toLowerCase());
  if (!mime) {
    throw new Error(`Unsupported image type: ${path.extname(resolved)} (use png/jpg/webp/avif)`);
  }
  const bytes = readFileSync(resolved);
  if (bytes.byteLength > 25 * 1024 * 1024) {
    throw new Error(`Image is larger than 25MB (${(bytes.byteLength / 1048576).toFixed(1)}MB).`);
  }
  return { dataUrl: `data:${mime};base64,${bytes.toString("base64")}`, resolved, mime };
}

function saveDataUrl(dataUrl, outputPath) {
  const comma = dataUrl.indexOf(",");
  const bytes = Buffer.from(dataUrl.slice(comma + 1), "base64");
  const resolved = path.resolve(outputPath);
  writeFileSync(resolved, bytes);
  return { path: resolved, bytes: bytes.byteLength };
}

/* ---------------------------------- Tools ---------------------------------- */

const TOOLS = [
  {
    name: "ai_upscaler_health",
    description:
      "Connectivity check for the Ai_UpScaler studio. Returns the studio URL, default provider, available provider count, AI configuration source, and MCP server version.",
    inputSchema: { type: "object", properties: {} },
    async run() {
      const catalog = await api("/api/upscale");
      const ai = await api("/api/ai/config").catch(() => null);
      const available = catalog.providers.filter((provider) => provider.available).length;
      return [
        `ok · Ai_UpScaler studio reachable at ${LUMINA_URL}`,
        `MCP server ${SERVER_INFO.version} · ${TOOLS.length} tools`,
        `Default provider: ${catalog.defaultProvider} · ${available}/${catalog.providers.length} providers available`,
        `AI config: ${ai?.config ? `${ai.config.baseUrl} (${ai.config.source})` : "demo / not configured"}`,
      ].join("\n");
    },
  },
  {
    name: "ai_upscaler_status",
    description:
      "Ai_UpScaler studio status: upscale providers (demo/Replicate/Fal/local/OpenAI-compatible), AI provider configuration (masked), limits and batch capabilities.",
    inputSchema: { type: "object", properties: {} },
    async run() {
      const catalog = await api("/api/upscale");
      const ai = await api("/api/ai/config").catch(() => null);
      return [
        `Ai_UpScaler at ${LUMINA_URL}`,
        `Default provider: ${catalog.defaultProvider}`,
        ...catalog.providers.map((p) => `  · ${p.label} (${p.id}, ${p.mode}): ${p.available ? "available" : "not configured"} — ${p.detail}`),
        `Limits: ${catalog.limits.maxEdge}px edge, ${catalog.limits.maxFileBytes / 1048576}MB files, ${catalog.limits.allowedMime.join(", ")}`,
        ai?.config
          ? `AI provider: ${ai.config.baseUrl} · image model ${ai.config.model || "auto"} · vision ${ai.config.visionModel || "auto"} · key ${ai.config.apiKeyMask || "none"} (${ai.config.source})`
          : "AI provider: not configured (demo engine active)",
      ].join("\n");
    },
  },
  {
    name: "ai_upscaler_configure",
    description:
      "Configure the OpenAI-compatible AI provider at runtime: preset (openai, gemini, openrouter, groq, together, ollama, lmstudio, vllm, custom), base URL, API key, image/vision models. Omit apiKey to keep the stored one.",
    inputSchema: {
      type: "object",
      properties: {
        preset: { type: "string", description: "Provider preset id (default openai)" },
        baseUrl: { type: "string", description: "OpenAI-compatible base URL, e.g. https://api.openai.com/v1" },
        apiKey: { type: "string", description: "API key (omit to reuse the stored key)" },
        model: { type: "string", description: "Image-edit model for upscaling (auto when empty)" },
        visionModel: { type: "string", description: "Vision chat model for smart context (auto when empty)" },
      },
    },
    async run(args = {}) {
      const current = await api("/api/ai/config").catch(() => null);
      const payload = await api("/api/ai/config", {
        method: "PUT",
        body: JSON.stringify({
          preset: args.preset ?? current?.config?.preset ?? "openai",
          baseUrl: args.baseUrl ?? current?.config?.baseUrl ?? "https://api.openai.com/v1",
          apiKey: args.apiKey ?? "",
          model: args.model ?? current?.config?.model ?? "",
          visionModel: args.visionModel ?? current?.config?.visionModel ?? "",
        }),
      });
      return `Saved: ${payload.config.baseUrl} · image ${payload.config.model || "auto"} · vision ${payload.config.visionModel || "auto"} · key ${payload.config.apiKeyMask || "none"}`;
    },
  },
  {
    name: "ai_upscaler_models",
    description: "Auto-fetch the model catalogue from the configured OpenAI-compatible endpoint (GET /v1/models).",
    inputSchema: {
      type: "object",
      properties: { filter: { type: "string", description: "Optional substring filter" } },
    },
    async run(args = {}) {
      const payload = await api("/api/ai/models?refresh=1");
      const models = args.filter ? payload.models.filter((m) => m.includes(args.filter)) : payload.models;
      return `${payload.models.length} models${args.filter ? `, ${models.length} match "${args.filter}"` : ""}:\n${models.slice(0, 80).join("\n") || "(none)"}`;
    },
  },
  {
    name: "ai_upscaler_analyze",
    description:
      "Smart context: send an image to the configured vision model and get suggested upscale settings (preset, engine, denoise, sharpen, creative params).",
    inputSchema: {
      type: "object",
      required: ["image_path"],
      properties: { image_path: { type: "string", description: "Path to a local png/jpg/webp/avif file" } },
    },
    async run(args) {
      const { dataUrl } = loadImageDataUrl(args.image_path);
      const payload = await api("/api/ai/analyze", {
        method: "POST",
        body: JSON.stringify({ image: dataUrl, mime: "image/jpeg" }),
      });
      return [
        `Suggested settings:`,
        `  preset ${payload.settings.preset} · engine ${payload.settings.engine}`,
        `  denoise ${payload.settings.denoise} · sharpen ${payload.settings.sharpen} · decompress ${payload.settings.decompress}`,
        `  creativity ${payload.settings.creativity} · resemblance ${payload.settings.resemblance} · hdr ${payload.settings.hdr} · fractality ${payload.settings.fractality}`,
        `  faceRecovery ${payload.settings.faceRecovery} (${payload.settings.faceStrength})`,
        payload.settings.prompt ? `  prompt: ${payload.settings.prompt}` : "",
        `  why: ${payload.reason}`,
      ]
        .filter(Boolean)
        .join("\n");
    },
  },
  {
    name: "ai_upscaler_upscale",
    description:
      "Upscale an image through the Ai_UpScaler studio (demo engine, configured AI provider, or pinned provider) and save the result next to the input or to output_path.",
    inputSchema: {
      type: "object",
      required: ["image_path"],
      properties: {
        image_path: { type: "string", description: "Path to a local png/jpg/webp/avif file" },
        provider: { type: "string", description: "openai-compat | replicate | fal | local | demo (default: studio auto)" },
        engine: { type: "string", enum: ["faithful", "creative"], description: "default faithful" },
        target: { type: "string", enum: ["4k", "2x", "4x", "8x"], description: "default 4k" },
        output_path: { type: "string", description: "Where to write the result (default: <input>.4k.png)" },
        wait: { type: "boolean", description: "Poll until done (default true)" },
      },
    },
    async run(args) {
      const { dataUrl, resolved } = loadImageDataUrl(args.image_path);
      const dims = await imageDimensions(resolved);
      const created = await api("/api/upscale", {
        method: "POST",
        body: JSON.stringify({
          provider: args.provider,
          engine: args.engine === "creative" ? "creative" : "faithful",
          settings: { target: { mode: args.target ?? "4k", customW: 3840, customH: 2160, lock: true } },
          source: {
            name: path.basename(resolved),
            mime: EXT_MIME.get(path.extname(resolved).toLowerCase()) ?? "image/png",
            width: dims.width,
            height: dims.height,
          },
          upload: dataUrl,
        }),
      });

      const job = created.job;
      const wait = args.wait !== false;
      if (!wait) {
        return `Job ${job.id} created (${job.provider}, ${job.plan.width}×${job.plan.height}). Poll with lumina_job.`;
      }

      const deadline = Date.now() + POLL_TIMEOUT_MS;
      let final = job;
      while (Date.now() < deadline) {
        final = (await api(`/api/upscale/${job.id}`)).job;
        if (final.status === "done" || final.status === "error" || final.status === "canceled") break;
        await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
      }

      if (final.status === "error") throw new Error(final.error ?? "Job failed.");
      if (final.status !== "done") throw new Error(`Job ${job.id} timed out (${final.status}).`);

      const resultResponse = await fetch(`${LUMINA_URL}${final.resultUrl}`);
      if (!resultResponse.ok) throw new Error(`Could not download the result (HTTP ${resultResponse.status}).`);
      const buffer = Buffer.from(await resultResponse.arrayBuffer());
      const outputPath = args.output_path ?? resolved.replace(/\.[^.]+$/, "") + ".4k.png";
      writeFileSync(path.resolve(outputPath), buffer);

      return `Done in ${final.provider}: ${job.plan.sourceWidth}×${job.plan.sourceHeight} → ${final.plan.width}×${final.plan.height} (${(buffer.byteLength / 1048576).toFixed(2)}MB)\nSaved: ${path.resolve(outputPath)}`;
    },
  },
  {
    name: "ai_upscaler_job",
    description: "Read the status of an upscale job (progress, phase, plan, error).",
    inputSchema: {
      type: "object",
      required: ["job_id"],
      properties: { job_id: { type: "string" } },
    },
    async run(args) {
      const payload = await api(`/api/upscale/${args.job_id}`);
      const job = payload.job;
      return `Job ${job.id}: ${job.status} · ${job.phase} · ${job.progress}% · ${job.provider} · plan ${job.plan.width}×${job.plan.height}${job.error ? `\nError: ${job.error}` : ""}`;
    },
  },
];

/** Backwards-compatible aliases for the original `lumina_*` tool names. */
const TOOL_ALIASES = {
  lumina_health: "ai_upscaler_health",
  lumina_status: "ai_upscaler_status",
  lumina_configure_ai: "ai_upscaler_configure",
  lumina_list_models: "ai_upscaler_models",
  lumina_analyze: "ai_upscaler_analyze",
  lumina_upscale: "ai_upscaler_upscale",
  lumina_job: "ai_upscaler_job",
};

async function imageDimensions(filePath) {
  // Parse PNG IHDR / JPEG SOF without dependencies; dimensions are needed for
  // the plan math. Anything unparseable falls back to a conservative estimate.
  try {
    const buffer = readFileSync(filePath);
    if (buffer.length > 24 && buffer.readUInt32BE(12) === 0x49484452) {
      return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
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

/* ---------------------------------- Dispatch ---------------------------------- */

let buffer = "";
let stdinEnded = false;
let pending = 0;

function maybeExit() {
  if (stdinEnded && pending === 0) process.exit(0);
}

process.stdin.setEncoding("utf8");
process.stdin.on("data", (chunk) => {
  buffer += chunk;
  let newline;
  while ((newline = buffer.indexOf("\n")) >= 0) {
    const line = buffer.slice(0, newline).trim();
    buffer = buffer.slice(newline + 1);
    if (line) {
      pending += 1;
      handleMessage(line)
        .catch((err) => console.error("[mcp] dispatch failed", err))
        .finally(() => {
          pending -= 1;
          maybeExit();
        });
    }
  }
});
process.stdin.on("end", () => {
  stdinEnded = true;
  maybeExit();
});

async function handleMessage(line) {
  let message;
  try {
    message = JSON.parse(line);
  } catch {
    return;
  }

  const { id, method, params } = message;
  if (id === undefined || id === null) return; // notification

  switch (method) {
    case "initialize":
      result(id, {
        protocolVersion: PROTOCOL_VERSION,
        capabilities: { tools: {} },
        serverInfo: SERVER_INFO,
        instructions:
          "Ai_UpScaler studio control. Start the studio first (npm run dev or npm start), then call ai_upscaler_health. Use ai_upscaler_status for providers/limits, ai_upscaler_configure for the OpenAI-compatible provider, ai_upscaler_models to fetch models, ai_upscaler_analyze for smart-context settings, ai_upscaler_upscale for a file-to-4K run, and ai_upscaler_job to poll. Legacy lumina_* names are accepted as aliases.",
      });
      return;
    case "ping":
      result(id, {});
      return;
    case "tools/list":
      result(id, {
        tools: TOOLS.map(({ name, description, inputSchema }) => ({ name, description, inputSchema })),
      });
      return;
    case "tools/call": {
      const requested = params?.name;
      const resolved = TOOL_ALIASES[requested] ?? requested;
      const tool = TOOLS.find((entry) => entry.name === resolved);
      if (!tool) {
        error(id, -32602, `Unknown tool: ${requested}`);
        return;
      }
      try {
        toolText(id, await tool.run(params.arguments ?? {}));
      } catch (err) {
        toolError(id, err instanceof Error ? err.message : String(err));
      }
      return;
    }
    default:
      error(id, -32601, `Method not supported: ${method}`);
  }
}

console.error(
  `[ai-upscaler MCP] ready · studio at ${LUMINA_URL} · ${TOOLS.length} tools · legacy lumina_* aliases enabled`,
);
