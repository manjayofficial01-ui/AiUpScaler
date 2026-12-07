import { normalizeAiConfig, type AiConfigInput, type AiConfigPublic } from "@/lib/ai/config";

/**
 * Runtime AI provider configuration.
 *
 * Defaults come from the environment (OPENAI_BASE_URL / OPENAI_API_KEY / …);
 * the browser and the MCP server can override them at runtime through
 * `/api/ai/config`. The override lives in the server process memory — no
 * secrets are ever persisted to disk by the app.
 */

type AiRuntimeState = {
  override: AiConfigInput | null;
  models: { ids: string[]; fetchedAt: number; source: string } | null;
};

const globalState = globalThis as unknown as { __luminaAiRuntime?: AiRuntimeState };

function state(): AiRuntimeState {
  if (!globalState.__luminaAiRuntime) {
    globalState.__luminaAiRuntime = { override: null, models: null };
  }
  return globalState.__luminaAiRuntime;
}

function envConfig(): AiConfigInput | null {
  const baseUrl = process.env.OPENAI_BASE_URL?.trim() || process.env.OPENAI_API_BASE?.trim();
  const apiKey = process.env.OPENAI_API_KEY?.trim() || "";
  if (!baseUrl && !apiKey) return null;
  try {
    return normalizeAiConfig({
      preset: process.env.OPENAI_PRESET?.trim() || "openai",
      baseUrl: baseUrl || "https://api.openai.com/v1",
      apiKey,
      model: process.env.OPENAI_IMAGE_MODEL?.trim() || "",
      visionModel: process.env.OPENAI_VISION_MODEL?.trim() || "",
    });
  } catch {
    return null;
  }
}

export function getAiConfig(): AiConfigInput | null {
  return state().override ?? envConfig();
}

export function getAiConfigSource(): "runtime" | "env" | "none" {
  if (state().override) return "runtime";
  return envConfig() ? "env" : "none";
}

export function setAiConfig(raw: unknown): AiConfigInput {
  const input = { ...((raw ?? {}) as Record<string, unknown>) };
  const previous = state().override ?? envConfig();
  const blankKey = !input.apiKey || (typeof input.apiKey === "string" && !input.apiKey.trim());

  // Re-saving a model/preset pick must not require re-pasting the secret.
  // Reuse the current key only when the endpoint is unchanged; switching from
  // OpenRouter to OpenAI must not silently send the OpenRouter key.
  if (blankKey && previous?.apiKey) {
    const normalizeUrl = (value: string) => {
      let candidate = value.trim();
      if (!/^https?:\/\//i.test(candidate)) candidate = `http://${candidate}`;
      try {
        const url = new URL(candidate);
        return url.origin + (url.pathname === "/" ? "" : url.pathname.replace(/\/$/, ""));
      } catch {
        return candidate.replace(/\/$/, "");
      }
    };
    const requestedBaseUrl = typeof input.baseUrl === "string" ? input.baseUrl.trim() : "";
    const requestedPreset = typeof input.preset === "string" ? input.preset : previous.preset;
    const sameEndpoint = requestedBaseUrl
      ? normalizeUrl(requestedBaseUrl) === normalizeUrl(previous.baseUrl)
      : requestedPreset === previous.preset;
    if (sameEndpoint) input.apiKey = previous.apiKey;
  }

  return commit(input);
}

function commit(raw: unknown): AiConfigInput {
  const config = normalizeAiConfig(raw);
  state().override = config;
  state().models = null; // a new endpoint invalidates the model cache
  return config;
}

export function clearAiConfig(): void {
  state().override = null;
  state().models = null;
}

const MODEL_CACHE_TTL_MS = 1000 * 60 * 5;

export function cachedModels(): string[] | null {
  const cached = state().models;
  if (!cached) return null;
  if (Date.now() - cached.fetchedAt > MODEL_CACHE_TTL_MS) return null;
  return cached.ids;
}

export function cacheModels(ids: string[], source: string): string[] {
  state().models = { ids, fetchedAt: Date.now(), source };
  return ids;
}

export function invalidateModels(): void {
  state().models = null;
}

export function publicAiConfig(): AiConfigPublic | null {
  const config = getAiConfig();
  if (!config) return null;
  const { apiKey, ...rest } = config;
  return {
    ...rest,
    providerId: "openai-compat",
    apiKeyMask: apiKey
      ? apiKey.length <= 8
        ? `${apiKey.slice(0, 2)}…${apiKey.slice(-2)}`
        : `${apiKey.slice(0, 5)}…${apiKey.slice(-4)}`
      : "",
    configured: Boolean(apiKey) || isLocal(config.baseUrl),
    source: getAiConfigSource(),
  };
}

function isLocal(baseUrl: string): boolean {
  try {
    return /^(127\.0\.0\.1|localhost|\[::1\]|0\.0\.0\.0)$/i.test(new URL(baseUrl).hostname);
  } catch {
    return false;
  }
}
