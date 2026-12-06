import { AI_PROVIDER_ID, assertImagePayload, isLocalEndpoint, maskApiKey, type AiConfigInput, type AiConfigPublic } from "@/lib/ai/config";
import type { ServerJob } from "../jobs";
import { safeResultUrl } from "../url-guard";
import { ProviderError, requireImage, type ProviderPollResult, type ProviderSubmitInput, type ProviderSubmitResult, type UpscaleProvider } from "./types";

/**
 * OpenAI-compatible provider.
 *
 * Remote upscaling goes through `POST {baseUrl}/images/edits` (JSON first,
 * multipart fallback for servers that follow the OpenAI form contract).
 * Supports OpenAI, Gemini's compatibility layer, OpenRouter, Groq, Together
 * and local runtimes (Ollama, LM Studio, vLLM) that expose the same shapes.
 */

const REQUEST_TIMEOUT_MS = 1000 * 60 * 4;

const EDIT_SIZES = ["1024x1024", "1536x1024", "1024x1536"] as const;

export function pickEditSize(width: number, height: number): string {
  const aspect = width / Math.max(1, height);
  if (aspect > 1.25) return EDIT_SIZES[1]; // landscape
  if (aspect < 0.8) return EDIT_SIZES[2]; // portrait
  return EDIT_SIZES[0];
}

function dataUrlToBlob(dataUrl: string): { blob: Blob; mime: string } {
  const comma = dataUrl.indexOf(",");
  const header = dataUrl.slice(0, comma);
  const mime = (header.slice(5, header.indexOf(";")) || "image/png").toLowerCase();
  const bytes = Buffer.from(dataUrl.slice(comma + 1), "base64");
  return { blob: new Blob([new Uint8Array(bytes)], { type: mime }), mime };
}

async function readErrorMessage(response: Response): Promise<string> {
  const text = await response.text().catch(() => "");
  try {
    const parsed = JSON.parse(text) as { error?: { message?: string } | string };
    if (typeof parsed.error === "string") return parsed.error;
    if (parsed.error?.message) return parsed.error.message;
  } catch {
    // fall through to raw text
  }
  return text.slice(0, 240) || `HTTP ${response.status}`;
}

async function fetchWithTimeout(url: string, init: RequestInit): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    return await fetch(url, { ...init, signal: controller.signal, cache: "no-store" });
  } finally {
    clearTimeout(timer);
  }
}

export interface OpenAiRuntime {
  getConfig: () => AiConfigInput | null;
  /** Resolve the image-edit model, falling back to a plausible fetched one. */
  resolveModel: () => Promise<string>;
  /** Resolve the vision chat model for smart context. */
  resolveVisionModel: () => Promise<string>;
}

async function requireConfig(runtime: OpenAiRuntime): Promise<AiConfigInput> {
  const config = runtime.getConfig();
  if (!config) throw new ProviderError("The AI provider is not configured.", 400);
  return config;
}

export interface ChatMessage {
  role: "system" | "user";
  content: string | Array<{ type: "text"; text: string } | { type: "image_url"; image_url: { url: string } }>;
}

export async function chatCompletion(
  runtime: OpenAiRuntime,
  messages: ChatMessage[],
  options: { jsonMode?: boolean; maxTokens?: number } = {},
): Promise<string> {
  const config = await requireConfig(runtime);
  const model = await runtime.resolveVisionModel();
  if (!model) throw new ProviderError("No vision model available. Set one in the AI provider settings.", 400);

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (config.apiKey) headers.Authorization = `Bearer ${config.apiKey}`;

  const response = await fetchWithTimeout(`${config.baseUrl}/chat/completions`, {
    method: "POST",
    headers,
    body: JSON.stringify({
      model,
      messages,
      ...(options.jsonMode ? { response_format: { type: "json_object" } } : {}),
      ...(options.maxTokens ? { max_tokens: options.maxTokens } : {}),
    }),
  });

  if (!response.ok) {
    throw new ProviderError(`AI request failed (${response.status}): ${await readErrorMessage(response)}`);
  }

  const payload = (await response.json()) as {
    choices?: Array<{ message?: { content?: string } }>;
  };
  const content = payload.choices?.[0]?.message?.content;
  if (!content) throw new ProviderError("The AI endpoint returned no content.");
  return content;
}

export async function editImage(
  runtime: OpenAiRuntime,
  input: { dataUrl: string; prompt: string; width: number; height: number },
): Promise<string> {
  const config = await requireConfig(runtime);
  assertImagePayload(input.dataUrl);
  const model = await runtime.resolveModel();
  if (!model) throw new ProviderError("No image model available. Set one in the AI provider settings.", 400);

  const headers: Record<string, string> = {};
  if (config.apiKey) headers.Authorization = `Bearer ${config.apiKey}`;

  // JSON variant first — accepted by OpenAI-compatible proxies and local
  // servers; then the strict multipart form contract for the real API.
  const json = await fetchWithTimeout(`${config.baseUrl}/images/edits`, {
    method: "POST",
    headers: { ...headers, "Content-Type": "application/json" },
    body: JSON.stringify({
      model,
      image: input.dataUrl,
      prompt: input.prompt || "upscale this image, preserve structure and identity, add natural high-frequency detail",
      size: pickEditSize(input.width, input.height),
      response_format: "b64_json",
      n: 1,
    }),
  }).catch((error: unknown) => {
    throw new ProviderError(error instanceof Error ? error.message : "AI endpoint unreachable.");
  });

  if (json.ok) {
    const url = await extractImageResult(json);
    if (url) return url;
    throw new ProviderError("The AI endpoint returned no image.");
  }

  if (json.status !== 400 && json.status !== 415 && json.status !== 422) {
    throw new ProviderError(`AI image request failed (${json.status}): ${await readErrorMessage(json)}`);
  }

  const { blob, mime } = dataUrlToBlob(input.dataUrl);
  const form = new FormData();
  form.append("model", model);
  form.append("image", blob, mime === "image/jpeg" ? "image.jpg" : "image.png");
  form.append("prompt", input.prompt || "upscale this image, preserve structure and identity");
  form.append("size", pickEditSize(input.width, input.height));
  form.append("response_format", "b64_json");
  form.append("n", "1");

  const multipart = await fetchWithTimeout(`${config.baseUrl}/images/edits`, {
    method: "POST",
    headers,
    body: form,
  });
  if (!multipart.ok) {
    throw new ProviderError(`AI image request failed (${multipart.status}): ${await readErrorMessage(multipart)}`);
  }
  const url = await extractImageResult(multipart);
  if (url) return url;
  throw new ProviderError("The AI endpoint returned no image.");
}

async function extractImageResult(response: Response): Promise<string | null> {
  const payload = (await response.json().catch(() => null)) as
    | { data?: Array<{ b64_json?: string; url?: string }> }
    | null;
  const first = payload?.data?.[0];
  if (!first) return null;
  if (first.b64_json) return `data:image/png;base64,${first.b64_json}`;
  return safeResultUrl(first.url);
}

export function createOpenAiRuntime(
  getConfig: () => AiConfigInput | null,
  knownModels: () => string[],
): OpenAiRuntime {
  const pickKnown = (pattern: RegExp): string =>
    knownModels().find((id) => pattern.test(id)) ?? "";
  return {
    getConfig,
    async resolveModel() {
      const config = await requireConfig({ getConfig } as OpenAiRuntime);
      if (config.model) return config.model;
      return pickKnown(/image|dall|flux|edit|seedream|imagen/i);
    },
    async resolveVisionModel() {
      const config = await requireConfig({ getConfig } as OpenAiRuntime);
      if (config.visionModel) return config.visionModel;
      return pickKnown(/gpt-4|gpt-5|vision|gemini|llama-4|vl|claude|qwen/i);
    },
  };
}

export function openAiConfigSummary(
  config: AiConfigInput | null,
  source: "runtime" | "env" | "none" = "none",
): AiConfigPublic | null {
  if (!config) return null;
  const { apiKey, ...rest } = config;
  return {
    ...rest,
    providerId: AI_PROVIDER_ID,
    apiKeyMask: maskApiKey(apiKey),
    configured: Boolean(apiKey) || isLocalEndpoint(config.baseUrl),
    source,
  };
}

/** Upscale provider wiring the OpenAI-compatible endpoint into the job system. */
export function createOpenAiCompatProvider(runtime: OpenAiRuntime, isConfigured: () => boolean): UpscaleProvider {
  return {
    id: AI_PROVIDER_ID,
    label: "OpenAI-compatible",
    mode: "remote",
    engines: ["faithful", "creative"],
    detail: "Chat/Images API · bring your own base URL",
    available: isConfigured,

    async submit(request: ProviderSubmitInput): Promise<ProviderSubmitResult> {
      const image = requireImage(request);
      const creative = request.engine === "creative";
      const prompt = creative
        ? request.settings.prompt.trim() ||
          "upscale with rich generative micro-detail, natural texture, cinematic depth"
        : "upscale this image faithfully: preserve structure, text and identity, remove compression artifacts";

      const resultUrl = await editImage(runtime, {
        dataUrl: image.dataUrl,
        prompt,
        width: request.plan.width,
        height: request.plan.height,
      });

      // Images endpoints answer synchronously; the URL is stored server-side
      // and the browser receives only the proxy path.
      return { externalId: null, resultUrl };
    },

    async poll(_job: ServerJob): Promise<ProviderPollResult> {
      return { status: "processing", progress: 50 };
    },
  };
}
