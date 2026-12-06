import type { ServerJob } from "../jobs";
import { safeResultUrl, sameOrigin } from "../url-guard";
import { ProviderError, requireImage, type ProviderPollResult, type ProviderSubmitInput, type ProviderSubmitResult, type UpscaleProvider } from "./types";

/**
 * Generic local inference adapter for a self-hosted Real-ESRGAN /
 * Flux-Upscaler service.
 *
 * POST $LOCAL_INFERENCE_URL
 *   { image, engine, scale, params: {...}, prompt }
 * → { image_url | url | data_url }            (synchronous), or
 * → { status_url }                            (async, poll for the same shape)
 */
export const localProvider: UpscaleProvider = {
  id: "local",
  label: "Local inference",
  mode: "remote",
  engines: ["faithful", "creative"],
  detail: "Self-hosted Real-ESRGAN / Flux",
  available: () => Boolean(process.env.LOCAL_INFERENCE_URL?.trim()),

  async submit(input: ProviderSubmitInput): Promise<ProviderSubmitResult> {
    const image = requireImage(input);
    const endpoint = process.env.LOCAL_INFERENCE_URL!.trim();
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    const token = process.env.LOCAL_INFERENCE_TOKEN?.trim();
    if (token) headers.Authorization = `Bearer ${token}`;

    const response = await fetch(endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify({
        image: image.dataUrl,
        engine: input.engine,
        scale: input.plan.modelScale,
        target: { width: input.plan.width, height: input.plan.height },
        prompt: input.settings.prompt,
        params: {
          denoise: input.settings.denoise,
          sharpen: input.settings.sharpen,
          decompress: input.settings.decompress,
          creativity: input.settings.creativity,
          resemblance: input.settings.resemblance,
          hdr: input.settings.hdr,
          fractality: input.settings.fractality,
          face_recovery: input.settings.faceRecovery,
          face_strength: input.settings.faceStrength,
        },
      }),
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new ProviderError(`Local inference failed (${response.status}): ${detail.slice(0, 240)}`);
    }

    const payload = (await response.json()) as {
      image_url?: string;
      url?: string;
      data_url?: string;
      status_url?: string;
      id?: string;
    };

    const immediate = safeResultUrl(payload.image_url || payload.url || payload.data_url);
    if (immediate) return { externalId: null, resultUrl: immediate };
    if (payload.status_url) {
      // The poll URL is fetched with the inference token attached, so it has to
      // stay on the configured endpoint's origin.
      if (!sameOrigin(payload.status_url, endpoint)) {
        throw new ProviderError("Local inference returned a status URL on a different origin.");
      }
      return { externalId: payload.id ?? "local", providerState: { statusUrl: payload.status_url } };
    }
    throw new ProviderError("Local inference returned an unexpected payload.");
  },

  async poll(job: ServerJob): Promise<ProviderPollResult> {
    const endpoint = process.env.LOCAL_INFERENCE_URL?.trim();
    const statusUrl = job.providerState?.statusUrl;
    if (!statusUrl) return { status: "processing", progress: 50 };
    if (!endpoint || !sameOrigin(statusUrl, endpoint)) {
      return { status: "error", error: "Local inference status URL is no longer trusted." };
    }
    const headers: Record<string, string> = {};
    const token = process.env.LOCAL_INFERENCE_TOKEN?.trim();
    if (token) headers.Authorization = `Bearer ${token}`;

    const response = await fetch(statusUrl, { headers, cache: "no-store" });
    if (!response.ok) throw new ProviderError(`Local inference poll failed (${response.status}).`);
    const payload = (await response.json()) as {
      image_url?: string;
      url?: string;
      data_url?: string;
      status?: string;
      error?: string;
    };
    const url = safeResultUrl(payload.image_url || payload.url || payload.data_url);
    if (url) return { status: "done", resultUrl: url, progress: 100 };
    if (payload.status === "failed") return { status: "error", error: payload.error ?? "Local inference failed." };
    return { status: "processing", progress: 60 };
  },
};
