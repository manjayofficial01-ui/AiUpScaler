import { uploadCharLimit } from "@/lib/limits";

/**
 * OpenAI-compatible AI configuration, shared by the browser, the route
 * handlers and the provider adapter. One protocol — `/v1/models`,
 * `/v1/chat/completions`, `/v1/images/edits` — covers hosted providers and
 * local runtimes alike.
 */

export const AI_PROVIDER_ID = "openai-compat";

export interface AiConfigInput {
  preset: string;
  baseUrl: string;
  apiKey: string;
  /** Image-edit model used for remote upscaling (empty = auto-pick). */
  model: string;
  /** Vision chat model used for smart context (empty = auto-pick). */
  visionModel: string;
}

export interface AiConfigPublic extends Omit<AiConfigInput, "apiKey"> {
  /** Masked key, e.g. `sk-…9x2f`. Never the raw secret. */
  apiKeyMask: string;
  configured: boolean;
  source: "runtime" | "env" | "none";
  providerId: string;
}

export interface AiEndpointPreset {
  id: string;
  label: string;
  baseUrl: string;
  /** Suggested image-edit model, when the service has a well-known one. */
  model?: string;
  visionModel?: string;
  needsKey: boolean;
  local?: boolean;
  detail: string;
}

/** Popular OpenAI-compatible endpoints, hosted and local. */
export const AI_ENDPOINT_PRESETS: AiEndpointPreset[] = [
  {
    id: "openai",
    label: "OpenAI",
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-image-1",
    visionModel: "gpt-4o-mini",
    needsKey: true,
    detail: "api.openai.com · images/edits + vision chat",
  },
  {
    id: "gemini",
    label: "Google Gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    visionModel: "gemini-2.5-flash",
    needsKey: true,
    detail: "Gemini OpenAI-compatibility layer",
  },
  {
    id: "openrouter",
    label: "OpenRouter",
    baseUrl: "https://openrouter.ai/api/v1",
    visionModel: "google/gemini-2.5-flash",
    needsKey: true,
    detail: "One key, hundreds of models",
  },
  {
    id: "groq",
    label: "Groq",
    baseUrl: "https://api.groq.com/openai/v1",
    visionModel: "meta-llama/llama-4-scout-17b-16e-instruct",
    needsKey: true,
    detail: "Ultra-low-latency inference",
  },
  {
    id: "together",
    label: "Together AI",
    baseUrl: "https://api.together.xyz/v1",
    visionModel: "Qwen/Qwen2.5-VL-72B-Instruct",
    needsKey: true,
    detail: "Open models, hosted",
  },
  {
    id: "ollama",
    label: "Ollama (local)",
    baseUrl: "http://127.0.0.1:11434/v1",
    local: true,
    needsKey: false,
    detail: "Local runtime · /v1 OpenAI-compatible",
  },
  {
    id: "lmstudio",
    label: "LM Studio (local)",
    baseUrl: "http://127.0.0.1:1234/v1",
    local: true,
    needsKey: false,
    detail: "Local runtime · /v1 OpenAI-compatible",
  },
  {
    id: "vllm",
    label: "vLLM (local)",
    baseUrl: "http://127.0.0.1:8000/v1",
    local: true,
    needsKey: false,
    detail: "Self-hosted OpenAI-compatible server",
  },
  {
    id: "custom",
    label: "Custom (OpenAI-compatible)",
    baseUrl: "",
    needsKey: true,
    detail: "Any OpenAI-compatible endpoint — paste its base URL",
  },
];

export const AI_PRESET_MAP: Record<string, AiEndpointPreset> = AI_ENDPOINT_PRESETS.reduce(
  (acc, preset) => ({ ...acc, [preset.id]: preset }),
  {} as Record<string, AiEndpointPreset>,
);

const LOCAL_HOST = /^(127\.0\.0\.1|localhost|\[::1\]|0\.0\.0\.0| host)$/i;

function isLocalBaseUrl(baseUrl: string): boolean {
  try {
    return LOCAL_HOST.test(new URL(baseUrl).hostname.trim());
  } catch {
    return false;
  }
}

export class AiConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AiConfigError";
  }
}

export function normalizeAiConfig(raw: unknown): AiConfigInput {
  if (!raw || typeof raw !== "object") throw new AiConfigError("Missing AI provider configuration.");
  const input = raw as Partial<AiConfigInput>;

  const preset = AI_PRESET_MAP[input.preset ?? ""] ? (input.preset as string) : "openai";
  const fallback = AI_PRESET_MAP[preset];

  let baseUrl = typeof input.baseUrl === "string" ? input.baseUrl.trim() : fallback.baseUrl;
  if (!baseUrl && preset === "custom") {
    throw new AiConfigError("Custom provider needs a base URL — paste the /v1 endpoint of your provider.");
  }
  if (!baseUrl) baseUrl = fallback.baseUrl;
  if (!/^https?:\/\//i.test(baseUrl)) baseUrl = `http://${baseUrl}`;
  try {
    const url = new URL(baseUrl);
    if (url.protocol !== "http:" && url.protocol !== "https:") {
      throw new AiConfigError("Base URL must use http or https.");
    }
    baseUrl = url.origin + (url.pathname === "/" ? "" : url.pathname.replace(/\/$/, ""));
  } catch (error) {
    if (error instanceof AiConfigError) throw error;
    throw new AiConfigError("Base URL is not a valid URL.");
  }

  const presetForUrl =
    AI_ENDPOINT_PRESETS.find((entry) => entry.baseUrl.replace(/\/$/, "") === baseUrl) ?? fallback;
  const apiKey = typeof input.apiKey === "string" ? input.apiKey.trim() : "";
  if (presetForUrl.needsKey && !apiKey && !isLocalBaseUrl(baseUrl)) {
    throw new AiConfigError(`${presetForUrl.label} requires an API key.`);
  }

  const text = (value: unknown, fallbackValue: string) =>
    typeof value === "string" && value.trim() ? value.trim().slice(0, 120) : fallbackValue;

  return {
    preset: presetForUrl.id,
    baseUrl,
    apiKey,
    model: text(input.model, presetForUrl.model ?? ""),
    visionModel: text(input.visionModel, presetForUrl.visionModel ?? ""),
  };
}

export function maskApiKey(apiKey: string): string {
  if (!apiKey) return "";
  if (apiKey.length <= 8) return `${apiKey.slice(0, 2)}…${apiKey.slice(-2)}`;
  return `${apiKey.slice(0, 5)}…${apiKey.slice(-4)}`;
}

export function isLocalEndpoint(baseUrl: string): boolean {
  return isLocalBaseUrl(baseUrl);
}

/** Guard for image payloads sent to chat/edits endpoints. */
export function assertImagePayload(dataUrl: string) {
  if (!dataUrl.startsWith("data:image/") || dataUrl.length > uploadCharLimit()) {
    throw new AiConfigError("A base64 image data URL within the server upload guard is required.");
  }
}
