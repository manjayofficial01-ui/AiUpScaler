import { NextResponse } from "next/server";
import { AI_ENDPOINT_PRESETS } from "@/lib/ai/config";
import { clearAiConfig, getAiConfigSource, publicAiConfig, setAiConfig } from "@/lib/server/ai-config";
import { AiConfigError } from "@/lib/ai/config";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "cache-control": "no-store" };

export async function GET() {
  return NextResponse.json(
    {
      config: publicAiConfig(),
      source: getAiConfigSource(),
      presets: AI_ENDPOINT_PRESETS.map(({ id, label, baseUrl, needsKey, local, detail, model, visionModel }) => ({
        id,
        label,
        baseUrl,
        needsKey,
        local: Boolean(local),
        detail,
        model,
        visionModel,
      })),
    },
    { headers: NO_STORE },
  );
}

export async function PUT(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const config = setAiConfig(body);
    return NextResponse.json(
      { config: publicAiConfig(), baseUrl: config.baseUrl, model: config.model },
      { headers: NO_STORE },
    );
  } catch (error) {
    if (error instanceof AiConfigError) {
      return NextResponse.json({ error: error.message }, { status: 400, headers: NO_STORE });
    }
    console.error("[api/ai/config]", error);
    return NextResponse.json({ error: "Could not save the AI configuration." }, { status: 500, headers: NO_STORE });
  }
}

export async function DELETE() {
  clearAiConfig();
  return NextResponse.json({ config: publicAiConfig() }, { headers: NO_STORE });
}
