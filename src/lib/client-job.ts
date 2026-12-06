"use client";

import { detectFaceCandidates } from "./face-detect";
import { isFaceRecoveryActive } from "./presets";
import { cropDimensions, planForImage } from "./resolution";
import { RenderCanceledError, renderUpscaled } from "./render";
import { useStudio } from "./store";
import { toast } from "./toast";
import type { ApiConfig, FaceBox, ImageItem, JobEnvelope, Phase, UpscaleRequest } from "./types";

const controllers = new Map<string, AbortController>();
const running = new Set<string>();

export function isJobRunning(id: string) {
  return running.has(id);
}

function sleep(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new RenderCanceledError());
    };
    signal.addEventListener("abort", onAbort, { once: true });
  });
}

async function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error("Could not read the source image."));
    reader.readAsDataURL(blob);
  });
}

async function sourceBitmap(url: string) {
  const response = await fetch(url);
  const blob = await response.blob();
  return createImageBitmap(blob);
}

/**
 * Remote engines answer at their model-native size; the final canvas pass
 * pins the pixels to the exact planned dimensions so exports stay 4K-exact.
 */
async function finalizeRemoteBlob(blob: Blob, width: number, height: number): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(blob);
  } catch {
    return blob;
  }
  if (bitmap.width === width && bitmap.height === height) {
    bitmap.close();
    return blob;
  }
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    bitmap.close();
    return blob;
  }
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  return new Promise((resolve, reject) => {
    canvas.toBlob((out) => (out ? resolve(out) : reject(new Error("Could not finalize the remote result."))), "image/png");
  });
}

export async function loadApiConfig(): Promise<ApiConfig | null> {
  try {
    const response = await fetch("/api/upscale", { cache: "no-store" });
    if (!response.ok) throw new Error("config");
    const config = (await response.json()) as ApiConfig;
    useStudio.getState().setApiConfig(config);
    return config;
  } catch {
    useStudio.getState().setConfigError(true);
    return null;
  }
}

async function runLocal(
  item: ImageItem,
  plan: ReturnType<typeof planForImage>,
  faces: FaceBox[],
  signal: AbortSignal,
  patch: (patch: Partial<ImageItem>) => void,
) {
  const bitmap = await sourceBitmap(item.originalUrl);
  try {
    const output = await renderUpscaled({
      bitmap,
      crop: item.crop,
      settings: item.settings,
      plan,
      faces,
      signal,
      onProgress: ({ phase, progress }) => patch({ phase, progress }),
    });
    if (signal.aborted) throw new RenderCanceledError();

    const previous = useStudio.getState().images.find((entry) => entry.id === item.id)?.resultUrl;
    if (previous) URL.revokeObjectURL(previous);
    const url = URL.createObjectURL(output.blob);

    patch({
      status: "done",
      phase: "finalizing",
      progress: 100,
      resultUrl: url,
      resultBlob: output.blob,
      resultWidth: output.width,
      resultHeight: output.height,
      error: null,
    });
  } finally {
    bitmap.close();
  }
}

async function runRemote(
  job: JobEnvelope,
  plan: ReturnType<typeof planForImage>,
  signal: AbortSignal,
  patch: (patch: Partial<ImageItem>) => void,
) {
  const startedAt = Date.now();

  while (true) {
    if (signal.aborted) throw new RenderCanceledError();
    if (Date.now() - startedAt > 1000 * 60 * 6) throw new Error("Remote job timed out after 6 minutes.");

    const response = await fetch(`/api/upscale/${job.id}`, { cache: "no-store", signal });
    if (response.status === 404) throw new Error("Job expired on the server.");
    if (!response.ok) throw new Error(`Could not read job status (${response.status}).`);

    const payload = (await response.json()) as { job: JobEnvelope };
    patch({
      status: payload.job.status,
      phase: payload.job.phase as Phase,
      progress: payload.job.progress,
      error: payload.job.error,
    });

    if (payload.job.status === "done") {
      if (!payload.job.resultUrl) throw new Error("Job finished without a result image.");
      const imageResponse = await fetch(payload.job.resultUrl, { signal });
      if (!imageResponse.ok) throw new Error("Could not download the upscaled result.");
      const blob = await imageResponse.blob();
      const finalized = await finalizeRemoteBlob(blob, payload.job.plan.width, payload.job.plan.height);
      const url = URL.createObjectURL(finalized);
      patch({
        status: "done",
        progress: 100,
        phase: "finalizing",
        resultUrl: url,
        resultBlob: finalized,
        resultWidth: payload.job.plan.width,
        resultHeight: payload.job.plan.height,
        error: null,
      });
      return;
    }

    if (payload.job.status === "error" || payload.job.status === "canceled") {
      throw new Error(payload.job.error ?? "The remote job did not complete.");
    }

    await sleep(1100, signal);
  }
}

export async function startUpscale(imageId: string) {
  if (running.has(imageId)) return;
  const store = useStudio.getState();
  const item = store.images.find((entry) => entry.id === imageId);
  if (!item) return;

  running.add(imageId);
  const controller = new AbortController();
  controllers.set(imageId, controller);
  const started = performance.now();
  let jobId: string | null = null;
  let jobMode: JobEnvelope["mode"] | null = null;

  const patch = (next: Partial<ImageItem>) => useStudio.getState().patchImage(imageId, next);
  patch({
    status: "processing",
    phase: "analyzing",
    progress: 0,
    error: null,
    durationMs: null,
  });

  try {
    const plan = planForImage({ width: item.width, height: item.height, crop: item.crop, settings: item.settings });
    const dims = cropDimensions(item.width, item.height, item.crop);

    let faces = item.faces;
    if (isFaceRecoveryActive(item.settings)) {
      try {
        const bitmap = await sourceBitmap(item.originalUrl);
        faces = await detectFaceCandidates(bitmap);
        bitmap.close();
        patch({ faces, facesScanned: true });
      } catch {
        faces = [];
      }
    }

    const body = (upload?: string): UpscaleRequest => ({
      engine: item.settings.engine,
      settings: item.settings,
      source: { name: item.name, mime: item.type, width: item.width, height: item.height },
      crop: item.crop,
      provider: store.preferredProvider && store.preferredProvider !== "auto" ? store.preferredProvider : undefined,
      upload,
    });

    const createJob = (upload?: string) =>
      fetch("/api/upscale", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body(upload)),
        signal: controller.signal,
      });

    let response = await createJob();

    if (response.status === 400) {
      const errorPayload = (await response.clone().json().catch(() => null)) as
        | { requiresUpload?: boolean }
        | null;
      if (errorPayload?.requiresUpload) {
        patch({ phase: "analyzing", progress: 2 });
        const sourceBlob = await (await fetch(item.originalUrl)).blob();
        const dataUrl = await blobToDataUrl(sourceBlob);
        response = await createJob(dataUrl);
      }
    }

    if (!response.ok) {
      const errorPayload = (await response.json().catch(() => null)) as { error?: string } | null;
      throw new Error(errorPayload?.error ?? `Job request failed (${response.status}).`);
    }

    const { job } = (await response.json()) as { job: JobEnvelope };
    jobId = job.id;
    jobMode = job.mode;
    patch({ jobId: job.id, provider: job.provider, progress: Math.max(1, job.progress) });

    if (job.mode === "remote") {
      await runRemote(job, plan, controller.signal, patch);
    } else {
      await runLocal(item, plan, faces, controller.signal, patch);
    }

    const durationMs = Math.round(performance.now() - started);
    patch({ durationMs });

    // Only on-device jobs report their own outcome; remote jobs are settled by
    // the server's poll loop.
    if (jobId && jobMode === "client") {
      void fetch(`/api/upscale/${jobId}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ status: "done", durationMs }),
      }).catch(() => undefined);
    }

    toast({
      variant: "success",
      title: "Upscale complete",
      description: `${dims.width}×${dims.height} → ${plan.width}×${plan.height} · ${(durationMs / 1000).toFixed(1)}s`,
    });
  } catch (error) {
    const aborted =
      error instanceof RenderCanceledError ||
      (error instanceof DOMException && error.name === "AbortError") ||
      (error as { name?: string } | null)?.name === "AbortError";

    if (aborted) {
      patch({ status: "canceled", phase: null, progress: 0, error: null });
      toast({ title: "Job canceled", description: item.name });
    } else {
      const message = error instanceof Error ? error.message : "Upscaling failed.";
      patch({ status: "error", phase: null, error: message, progress: 0 });
      toast({ variant: "error", title: "Upscale failed", description: message });
      if (jobId && jobMode === "client") {
        void fetch(`/api/upscale/${jobId}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ status: "error", error: message }),
        }).catch(() => undefined);
      }
    }
  } finally {
    running.delete(imageId);
    controllers.delete(imageId);
  }
}

export async function cancelUpscale(imageId: string) {
  const controller = controllers.get(imageId);
  const item = useStudio.getState().images.find((entry) => entry.id === imageId);
  if (controller) controller.abort();
  if (item?.jobId) {
    await fetch(`/api/upscale/${item.jobId}`, { method: "DELETE" }).catch(() => undefined);
  }
  if (!controller) {
    useStudio.getState().patchImage(imageId, {
      status: "canceled",
      phase: null,
      progress: 0,
      error: null,
    });
  }
}

export async function processAll() {
  const queue = useStudio
    .getState()
    .images.filter((item) => item.status !== "done" && item.status !== "processing")
    .map((item) => item.id);

  if (!queue.length) {
    toast({ title: "Queue is clear", description: "Every image in this batch is already upscaled." });
    return;
  }

  for (const id of queue) {
    if (useStudio.getState().images.find((item) => item.id === id)?.status === "canceled") continue;
    await startUpscale(id);
  }
}
