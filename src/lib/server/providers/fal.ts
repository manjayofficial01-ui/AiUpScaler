import type { ServerJob } from "../jobs";
import { safeResultUrl } from "../url-guard";
import { ProviderError, requireImage, type ProviderPollResult, type ProviderSubmitInput, type ProviderSubmitResult, type UpscaleProvider } from "./types";

const QUEUE = "https://queue.fal.run";

/** Queue URLs are polled with the Fal key attached, so they must stay on Fal. */
function falQueueUrl(value: unknown): string | null {
  const url = safeResultUrl(value);
  if (!url) return null;
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== "https:") return null;
    return parsed.hostname === "fal.run" || parsed.hostname.endsWith(".fal.run") ? url : null;
  } catch {
    return null;
  }
}

function key() {
  return process.env.FAL_KEY?.trim() || "";
}

interface FalSubmitResponse {
  request_id: string;
  status_url?: string;
  response_url?: string;
  cancel_url?: string;
}

interface FalStatusResponse {
  status: "IN_QUEUE" | "IN_PROGRESS" | "COMPLETED";
  queue_position?: number;
}

interface FalResultResponse {
  image?: { url?: string } | string;
  images?: Array<{ url?: string }>;
}

function resultUrl(payload: FalResultResponse): string | null {
  if (typeof payload.image === "string") return payload.image;
  if (payload.image?.url) return payload.image.url;
  const first = payload.images?.[0]?.url;
  return first ?? null;
}

/** Fal.ai adapter — Real-ESRGAN over the queue API. */
export const falProvider: UpscaleProvider = {
  id: "fal",
  label: "Fal.ai",
  mode: "remote",
  engines: ["faithful"],
  detail: "Real-ESRGAN · queue API",
  available: () => Boolean(key()),

  async submit(input: ProviderSubmitInput): Promise<ProviderSubmitResult> {
    const image = requireImage(input);
    const response = await fetch(`${QUEUE}/fal-ai/real-esrgan`, {
      method: "POST",
      headers: { Authorization: `Key ${key()}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        image_url: image.dataUrl,
        scale: Math.min(4, input.plan.modelScale),
        face: input.settings.faceRecovery,
        output_format: "png",
      }),
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new ProviderError(`Fal.ai rejected the job (${response.status}): ${detail.slice(0, 240)}`);
    }

    const payload = (await response.json()) as FalSubmitResponse;
    if (!payload.request_id) throw new ProviderError("Fal.ai did not return a request id.");

    const id = encodeURIComponent(payload.request_id);
    const statusUrl = falQueueUrl(payload.status_url) ?? `${QUEUE}/fal-ai/real-esrgan/requests/${id}/status`;
    const responseUrl = falQueueUrl(payload.response_url) ?? `${QUEUE}/fal-ai/real-esrgan/requests/${id}`;

    return { externalId: payload.request_id, providerState: { statusUrl, responseUrl } };
  },

  async poll(job: ServerJob): Promise<ProviderPollResult> {
    const statusUrl = falQueueUrl(job.providerState?.statusUrl);
    const responseUrl = falQueueUrl(job.providerState?.responseUrl);
    if (!statusUrl || !responseUrl) return { status: "error", error: "Missing or untrusted Fal.ai queue URLs." };

    const statusResponse = await fetch(statusUrl, {
      headers: { Authorization: `Key ${key()}` },
      cache: "no-store",
    });
    if (!statusResponse.ok) throw new ProviderError(`Fal.ai poll failed (${statusResponse.status}).`);
    const status = (await statusResponse.json()) as FalStatusResponse;

    if (status.status !== "COMPLETED") {
      const elapsed = Date.now() - job.createdAt;
      const progress = Math.min(90, Math.round((elapsed / Math.max(4000, job.estimatedMs * 2.4)) * 100));
      return { status: "processing", progress };
    }

    const resultResponse = await fetch(responseUrl, {
      headers: { Authorization: `Key ${key()}` },
      cache: "no-store",
    });
    if (!resultResponse.ok) throw new ProviderError(`Fal.ai result fetch failed (${resultResponse.status}).`);
    const payload = (await resultResponse.json()) as FalResultResponse;
    const url = resultUrl(payload);
    if (!url) return { status: "error", error: "Fal.ai finished without an image." };
    return { status: "done", resultUrl: url, progress: 100 };
  },

  async cancel(job: ServerJob) {
    const statusUrl = falQueueUrl(job.providerState?.statusUrl);
    if (!statusUrl) return;
    const cancelUrl = statusUrl.replace(/\/status$/, "/cancel");
    await fetch(cancelUrl, {
      method: "PUT",
      headers: { Authorization: `Key ${key()}` },
    }).catch(() => undefined);
  },
};
