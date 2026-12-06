import { NextResponse } from "next/server";
import { cacheModels, cachedModels, getAiConfig } from "@/lib/server/ai-config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "cache-control": "no-store" };
const REQUEST_TIMEOUT_MS = 15_000;

interface ModelsResponse {
  data?: Array<{ id?: string }>;
}

/**
 * Auto model fetch: lists models from the configured OpenAI-compatible
 * endpoint (`GET {baseUrl}/models`), with a five-minute cache.
 */
export async function GET(request: Request) {
  const config = getAiConfig();
  if (!config) {
    return NextResponse.json({ error: "The AI provider is not configured.", models: [] }, { status: 400, headers: NO_STORE });
  }

  const refresh = new URL(request.url).searchParams.get("refresh") === "1";
  if (!refresh) {
    const cached = cachedModels();
    if (cached) return NextResponse.json({ models: cached, cached: true }, { headers: NO_STORE });
  }

  const headers: Record<string, string> = {};
  if (config.apiKey) headers.Authorization = `Bearer ${config.apiKey}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(`${config.baseUrl}/models`, {
      headers,
      cache: "no-store",
      signal: controller.signal,
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      return NextResponse.json(
        { error: `Model fetch failed (${response.status}): ${detail.slice(0, 200)}`, models: [] },
        { status: 502, headers: NO_STORE },
      );
    }
    const payload = (await response.json()) as ModelsResponse;
    const ids = (payload.data ?? [])
      .map((entry) => (typeof entry?.id === "string" ? entry.id : ""))
      .filter(Boolean)
      .sort();
    cacheModels(ids, config.baseUrl);
    return NextResponse.json({ models: ids, cached: false }, { headers: NO_STORE });
  } catch (error) {
    const message = error instanceof Error && error.name === "AbortError" ? "Model fetch timed out." : "Could not reach the AI endpoint.";
    console.error("[api/ai/models]", error);
    return NextResponse.json({ error: message, models: [] }, { status: 502, headers: NO_STORE });
  } finally {
    clearTimeout(timer);
  }
}
