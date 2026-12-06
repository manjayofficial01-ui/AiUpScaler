import { NextResponse } from "next/server";
import { planResolution, estimateDuration, cropDimensions, MAX_OUTPUT_EDGE, MAX_OUTPUT_PIXELS } from "@/lib/resolution";
import { createJob, getJob, toEnvelope, updateJob } from "@/lib/server/jobs";
import { providerCatalog, resolveProvider } from "@/lib/server/providers";
import { ProviderError } from "@/lib/server/providers/types";
import { ValidationError, assertPlanWithinLimits, normalizeRequest } from "@/lib/server/validate";
import type { ApiConfig } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_MIME = ["image/png", "image/jpeg", "image/webp", "image/avif"];

export async function GET() {
  const provider = resolveProvider();
  const config: ApiConfig = {
    defaultProvider: provider.id,
    providers: providerCatalog(),
    limits: {
      maxEdge: MAX_OUTPUT_EDGE,
      maxPixels: MAX_OUTPUT_PIXELS,
      maxFileBytes: 25 * 1024 * 1024,
      allowedMime: ALLOWED_MIME,
    },
  };
  return NextResponse.json(config, { headers: { "cache-control": "no-store" } });
}

export async function POST(request: Request) {
  try {
    const body = await request.json().catch(() => null);
    const input = normalizeRequest(body);

    const provider = resolveProvider(input.provider);
    const dims = cropDimensions(input.source.width, input.source.height, input.crop);
    const plan = planResolution({ width: dims.width, height: dims.height, target: input.settings.target });
    assertPlanWithinLimits(plan.width, plan.height);

    const estimatedMs = estimateDuration(plan, input.settings);

    const job = createJob({
      provider: provider.id,
      providerLabel: provider.label,
      mode: provider.mode,
      engine: input.engine,
      plan,
      estimatedMs,
      status: provider.mode === "client" ? "processing" : "queued",
    });

    if (provider.mode === "remote") {
      if (!input.upload) {
        return NextResponse.json(
          {
            error: `${provider.label} requires the source image with the job.`,
            requiresUpload: true,
            provider: provider.id,
          },
          { status: 400 },
        );
      }
      try {
        const submitted = await provider.submit({
          engine: input.engine,
          settings: input.settings,
          plan,
          image: { mime: input.source.mime, dataUrl: input.upload },
        });
        updateJob(job.id, {
          externalId: submitted.externalId,
          providerState: submitted.providerState ?? null,
          resultUrl: submitted.resultUrl ?? null,
          status: submitted.resultUrl ? "done" : "processing",
          phase: submitted.resultUrl ? "finalizing" : "upscaling",
          progress: submitted.resultUrl ? 100 : 8,
        });
      } catch (error) {
        const message = error instanceof ProviderError ? error.message : "Provider submission failed.";
        updateJob(job.id, { status: "error", error: message, progress: 0 });
        return NextResponse.json({ error: message }, { status: 502 });
      }
    } else {
      updateJob(job.id, { phase: "analyzing", progress: 0 });
    }

    const created = getJob(job.id) ?? job;
    return NextResponse.json({ job: toEnvelope(created) }, { status: 201 });
  } catch (error) {
    if (error instanceof ValidationError) {
      return NextResponse.json({ error: error.message }, { status: error.status });
    }
    console.error("[api/upscale] unexpected error", error);
    return NextResponse.json({ error: "Unexpected server error while creating the job." }, { status: 500 });
  }
}
