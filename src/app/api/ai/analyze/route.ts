import { NextResponse } from "next/server";
import { isAllowedMime, uploadCharLimit } from "@/lib/limits";
import { defaultSettings, PRESETS } from "@/lib/presets";
import type { EngineMode, PresetId, Settings } from "@/lib/types";
import { chatCompletion, type ChatMessage } from "@/lib/server/providers/openai-compat";
import { createOpenAiRuntime } from "@/lib/server/providers/openai-compat";
import { getAiConfig, cachedModels } from "@/lib/server/ai-config";
import { ProviderError } from "@/lib/server/providers/types";
import { readJsonBody } from "@/lib/server/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "cache-control": "no-store" };

const SYSTEM_PROMPT = `You are an image-restoration advisor inside an AI upscaler studio.
Analyse the user's image and reply with STRICT JSON only, no markdown, matching:
{
  "preset": one of ${PRESETS.map((p) => `"${p.id}"`).join(" | ")},
  "engine": "faithful" | "creative",
  "denoise": 0-100 integer,
  "sharpen": 0-100 integer,
  "decompress": boolean (true when JPEG/WebP blocking artifacts are visible),
  "creativity": 0-100 integer (0 for photos/documents, higher for art/anime),
  "resemblance": 0-100 integer,
  "hdr": 0-100 integer (local contrast; 0-30 for most images),
  "fractality": 0-100 integer,
  "faceRecovery": boolean (true when human faces would benefit from re-detailing),
  "faceStrength": 0-100 integer,
  "prompt": "short guidance prompt for generative detail, empty for faithful photos",
  "reason": "one sentence explaining the choice"
}`;

function clampInt(value: unknown, fallback: number, min = 0, max = 100): number {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) return fallback;
  return Math.round(Math.min(max, Math.max(min, parsed)));
}

function sanitizeSuggestion(raw: unknown, defaults: Settings): { settings: Settings; reason: string } {
  const input = (raw ?? {}) as Record<string, unknown>;
  const presetIds = PRESETS.map((preset) => preset.id) as PresetId[];
  const engine: EngineMode = input.engine === "creative" ? "creative" : "faithful";
  const preset = presetIds.includes(input.preset as PresetId) ? (input.preset as PresetId) : defaults.preset;

  return {
    settings: {
      ...defaults,
      preset,
      engine,
      denoise: clampInt(input.denoise, defaults.denoise),
      sharpen: clampInt(input.sharpen, defaults.sharpen),
      decompress: Boolean(input.decompress),
      creativity: clampInt(input.creativity, engine === "creative" ? 45 : defaults.creativity),
      resemblance: clampInt(input.resemblance, defaults.resemblance),
      hdr: clampInt(input.hdr, defaults.hdr),
      fractality: clampInt(input.fractality, defaults.fractality),
      faceRecovery: Boolean(input.faceRecovery),
      faceStrength: clampInt(input.faceStrength, defaults.faceStrength),
      prompt: typeof input.prompt === "string" ? input.prompt.slice(0, 180) : "",
    },
    reason: typeof input.reason === "string" ? input.reason.slice(0, 300) : "",
  };
}

/**
 * Smart context: a vision model reads a downscaled copy of the frame and
 * returns a settings recipe. Nothing is generated — this only suggests
 * settings, which the user can still edit.
 */
export async function POST(request: Request) {
  const config = getAiConfig();
  if (!config) {
    return NextResponse.json(
      { error: "Configure an AI provider first (base URL + API key)." },
      { status: 400, headers: NO_STORE },
    );
  }

  try {
    const body = (await readJsonBody(request)) as
      | { image?: string; mime?: string; width?: number; height?: number; engine?: string }
      | null;

    const image = body?.image;
    if (!image || !image.startsWith("data:image/") || image.length > uploadCharLimit()) {
      return NextResponse.json({ error: "A base64 image data URL within the server upload guard is required." }, { status: 400, headers: NO_STORE });
    }

    const mime = image.slice(5, image.indexOf(";"));
    if (!isAllowedMime(mime)) {
      return NextResponse.json({ error: "Unsupported image format." }, { status: 400, headers: NO_STORE });
    }

    const defaults = defaultSettings();
    const width = Number.isFinite(body?.width) ? Math.round(body!.width as number) : 0;
    const height = Number.isFinite(body?.height) ? Math.round(body!.height as number) : 0;
    const context = [
      width && height ? `Source: ${width}×${height}px.` : "",
      body?.engine === "creative" ? "User lean: generative detail is welcome." : "User lean: preserve structure.",
    ]
      .filter(Boolean)
      .join(" ");

    const messages: ChatMessage[] = [
      { role: "system", content: SYSTEM_PROMPT },
      {
        role: "user",
        content: [
          { type: "text", text: `Suggest upscale settings for this image. ${context}` },
          { type: "image_url", image_url: { url: image } },
        ],
      },
    ];

    const runtime = createOpenAiRuntime(() => config, () => cachedModels() ?? []);
    const content = await chatCompletion(runtime, messages, { jsonMode: true, maxTokens: 400 });

    let parsed: unknown;
    try {
      parsed = JSON.parse(content.replace(/^```(?:json)?|```$/g, "").trim());
    } catch {
      return NextResponse.json({ error: "The model did not return valid JSON." }, { status: 502, headers: NO_STORE });
    }

    const { settings, reason } = sanitizeSuggestion(parsed, defaults);
    return NextResponse.json({ settings, reason }, { headers: NO_STORE });
  } catch (error) {
    if (error instanceof ProviderError) {
      return NextResponse.json({ error: error.message }, { status: error.status === 400 ? 400 : 502, headers: NO_STORE });
    }
    console.error("[api/ai/analyze]", error);
    return NextResponse.json({ error: "Smart context analysis failed." }, { status: 500, headers: NO_STORE });
  }
}
