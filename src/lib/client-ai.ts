"use client";

import { useStudio, type AiEndpointPresetSummary } from "./store";
import { toast } from "./toast";
import type { AiConfigPublic } from "./ai/config";
import type { Settings } from "./types";

/**
 * Browser-side helpers for the AI provider: configuration, auto model fetch
 * and smart context (vision-model settings suggestions).
 */

export async function loadAiConfig(): Promise<void> {
  try {
    const response = await fetch("/api/ai/config", { cache: "no-store" });
    if (!response.ok) throw new Error("config");
    const payload = (await response.json()) as {
      config: AiConfigPublic | null;
      presets: AiEndpointPresetSummary[];
    };
    useStudio.getState().setAiConfig(payload.config, payload.presets);
  } catch {
    // Non-fatal: the studio works without the AI provider.
  }
}

export async function saveAiConfig(input: {
  preset: string;
  baseUrl: string;
  apiKey: string;
  model: string;
  visionModel: string;
}): Promise<AiConfigPublic> {
  const response = await fetch("/api/ai/config", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(input),
  });
  const payload = (await response.json().catch(() => null)) as { config?: AiConfigPublic; error?: string } | null;
  if (!response.ok || !payload?.config) {
    throw new Error(payload?.error ?? "Could not save the AI configuration.");
  }
  useStudio.getState().setAiConfig(payload.config);
  return payload.config;
}

export async function fetchAiModels(refresh = true): Promise<string[]> {
  const response = await fetch(`/api/ai/models${refresh ? "?refresh=1" : ""}`, { cache: "no-store" });
  const payload = (await response.json().catch(() => null)) as { models?: string[]; error?: string } | null;
  if (!response.ok) throw new Error(payload?.error ?? "Model fetch failed.");
  return payload?.models ?? [];
}

function selectModels(models: string[], pattern: RegExp, fallback: string): string[] {
  const matching = models.filter((id) => pattern.test(id));
  return matching.length ? matching : models.length ? models : [fallback].filter(Boolean);
}

export async function fetchModelOptions(refresh = true): Promise<{
  imageModels: string[];
  visionModels: string[];
  total: number;
}> {
  const models = await fetchAiModels(true);
  return {
    imageModels: selectModels(models, /image|dall|flux|edit|seedream|imagen/i, ""),
    visionModels: selectModels(models, /gpt-4|gpt-5|vision|gemini|llama-4|vl|claude|qwen/i, ""),
    total: models.length,
  };
}

/** Downscale to a compact JPEG so the vision call stays cheap. */
async function thumbnailDataUrl(url: string, maxEdge = 768): Promise<string> {
  const blob = await (await fetch(url)).blob();
  const bitmap = await createImageBitmap(blob);
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(16, Math.round(bitmap.width * scale));
  const height = Math.max(16, Math.round(bitmap.height * scale));
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable.");
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (out) => {
        if (!out) return reject(new Error("Could not prepare the image for analysis."));
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.onerror = () => reject(new Error("Could not read the analysis image."));
        reader.readAsDataURL(out);
      },
      "image/jpeg",
      0.85,
    );
  });
}

export async function analyzeActiveImage(imageId: string): Promise<void> {
  const store = useStudio.getState();
  const item = store.images.find((entry) => entry.id === imageId);
  if (!item) return;
  if (!store.aiConfig?.configured) {
    toast({
      variant: "error",
      title: "AI provider not configured",
      description: "Add a base URL and API key in the AI provider panel first.",
    });
    return;
  }

  try {
    const image = await thumbnailDataUrl(item.originalUrl);
    const response = await fetch("/api/ai/analyze", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        image,
        mime: "image/jpeg",
        width: item.width,
        height: item.height,
        engine: item.settings.engine,
      }),
    });
    const payload = (await response.json().catch(() => null)) as
      | { settings?: Settings; reason?: string; error?: string }
      | null;
    if (!response.ok || !payload?.settings) {
      throw new Error(payload?.error ?? "Smart context analysis failed.");
    }

    store.patchSettings(imageId, payload.settings);
    toast({
      variant: "success",
      title: "Smart context applied",
      description: payload.reason || "Settings tuned for this frame.",
    });
  } catch (error) {
    toast({
      variant: "error",
      title: "Smart context failed",
      description: error instanceof Error ? error.message : "Unknown error.",
    });
  }
}
