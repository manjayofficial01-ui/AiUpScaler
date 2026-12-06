import type { ServerJob } from "../jobs";
import { ProviderError, requireImage, type ProviderPollResult, type ProviderSubmitInput, type ProviderSubmitResult, type UpscaleProvider } from "./types";

const API = "https://api.replicate.com/v1";

function token() {
  return process.env.REPLICATE_API_TOKEN?.trim() || "";
}

interface ReplicatePrediction {
  id: string;
  status: "starting" | "processing" | "succeeded" | "failed" | "canceled";
  output?: string | string[] | null;
  error?: string | null;
  logs?: string | null;
}

function outputUrl(prediction: ReplicatePrediction): string | null {
  const output = prediction.output;
  if (!output) return null;
  if (typeof output === "string") return output;
  if (Array.isArray(output)) return output.find((entry) => typeof entry === "string") ?? null;
  return null;
}

function predictionPath(externalId: string) {
  return encodeURIComponent(externalId);
}

/**
 * Replicate adapter.
 *  · Faithful → nightmareai/real-esrgan (structure-preserving ESRGAN)
 *  · Creative → philz1337x/clarity-upscaler (generative detail synthesis)
 */
export const replicateProvider: UpscaleProvider = {
  id: "replicate",
  label: "Replicate",
  mode: "remote",
  engines: ["faithful", "creative"],
  detail: "Real-ESRGAN · Clarity Upscaler",
  available: () => Boolean(token()),

  async submit(request: ProviderSubmitInput): Promise<ProviderSubmitResult> {
    const image = requireImage(request);
    const creative = request.engine === "creative";
    const settings = request.settings;

    const modelInput = creative
      ? {
          image: image.dataUrl,
          prompt: settings.prompt.trim() || "razor sharp micro detail, natural texture, high fidelity",
          negative_prompt: "blurry, artifacts, watermark, text",
          scale_factor: Math.min(4, request.plan.modelScale),
          creativity: Math.min(1, settings.creativity / 100),
          resemblance: Math.min(1, settings.resemblance / 100),
          hdr: Math.min(1, settings.hdr / 100),
          fractality: Math.min(1, settings.fractality / 100),
          face_enhancement: settings.faceRecovery && settings.creativity <= 60,
          face_enhancement_strength: Math.min(1, settings.faceStrength / 100),
          safety_checker: false,
        }
      : {
          image: image.dataUrl,
          scale: Math.min(4, request.plan.modelScale),
          face_enhance: settings.faceRecovery && settings.creativity <= 60,
        };

    const model = creative ? "philz1337x/clarity-upscaler" : "nightmareai/real-esrgan";

    const response = await fetch(`${API}/models/${model}/predictions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token()}`,
        "Content-Type": "application/json",
        Prefer: "wait=5",
      },
      body: JSON.stringify({ input: modelInput }),
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new ProviderError(`Replicate rejected the job (${response.status}): ${detail.slice(0, 240)}`);
    }

    const prediction = (await response.json()) as ReplicatePrediction;
    if (!prediction.id) throw new ProviderError("Replicate did not return a prediction id.");

    return {
      externalId: prediction.id,
      resultUrl: prediction.status === "succeeded" ? outputUrl(prediction) : null,
    };
  },

  async poll(job: ServerJob): Promise<ProviderPollResult> {
    if (!job.externalId) return { status: "error", error: "Missing Replicate prediction id." };
    const response = await fetch(`${API}/predictions/${predictionPath(job.externalId)}`, {
      headers: { Authorization: `Bearer ${token()}` },
      cache: "no-store",
    });
    if (!response.ok) {
      throw new ProviderError(`Replicate poll failed (${response.status}).`);
    }
    const prediction = (await response.json()) as ReplicatePrediction;

    if (prediction.status === "succeeded") {
      const url = outputUrl(prediction);
      if (!url) return { status: "error", error: "Replicate finished without an output image." };
      return { status: "done", resultUrl: url, progress: 100 };
    }
    if (prediction.status === "failed" || prediction.status === "canceled") {
      return { status: "error", error: prediction.error || `Prediction ${prediction.status}.` };
    }

    const elapsed = Date.now() - job.createdAt;
    const progress = Math.min(92, Math.round((elapsed / Math.max(4000, job.estimatedMs * 2.4)) * 100));
    return { status: "processing", progress };
  },

  async cancel(job: ServerJob) {
    if (!job.externalId) return;
    await fetch(`${API}/predictions/${predictionPath(job.externalId)}/cancel`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token()}` },
    }).catch(() => undefined);
  },
};
