import { NextResponse } from "next/server";
import { planResolution, estimateDuration, cropDimensions, MAX_OUTPUT_EDGE, MAX_OUTPUT_PIXELS } from "@/lib/resolution";
import { ALLOWED_MIME, uploadCharLimit } from "@/lib/limits";
import { JobCapacityError, createJob, getJob, toEnvelope, updateJob } from "@/lib/server/jobs";
import { readJsonBody } from "@/lib/server/http";
import { providerCatalog, resolveProvider } from "@/lib/server/providers";
import { ProviderError } from "@/lib/server/providers/types";
import { safeResultUrl } from "@/lib/server/url-guard";
import { ValidationError, assertPlanWithinLimits, normalizeRequest } from "@/lib/server/validate";
import type { ApiConfig } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const NO_STORE = { "cache-control": "no-store" };

export async function GET() {
  const provider = resolveProvider();
  const config: ApiConfig = {
    defaultProvider: provider.id,
    providers: providerCatalog(),
    limits: {
      maxEdge: MAX_OUTPUT_EDGE,
      maxPixels: MAX_OUTPUT_PIXELS,
      // On-device jobs have no file limit; this reports the remote-upload
      // stability guard (base64 data URL ceiling) for the provider path.
      maxFileBytes: Math.floor((uploadCharLimit() * 3) / 4),
      allowedMime: [...ALLOWED_MIME],
    },
  };
  return NextResponse.json(config, { headers: NO_STORE });
}

export async function POST(request: Request) {
  try {
    const body = await readJsonBody(request);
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
        // Keep the upstream URL server-side and hand the browser the proxy
        // path, exactly like the polled path does.
        const upstream = safeResultUrl(submitted.resultUrl);
        updateJob(job.id, {
          externalId: submitted.externalId,
          providerState: upstream
            ? { ...(submitted.providerState ?? {}), upstream }
            : (submitted.providerState ?? null),
          resultUrl: upstream ? `/api/upscale/${job.id}/result` : null,
          status: upstream ? "done" : "processing",
          phase: upstream ? "finalizing" : "upscaling",
          progress: upstream ? 100 : 8,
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
    return NextResponse.json({ job: toEnvelope(created) }, { status: 201, headers: NO_STORE });
  } catch (error) {
    if (error instanceof ValidationError) {
      return NextResponse.json({ error: error.message }, { status: error.status, headers: NO_STORE });
    }
    if (error instanceof JobCapacityError) {
      return NextResponse.json(
        { error: error.message },
        { status: 429, headers: { ...NO_STORE, "retry-after": "5" } },
      );
    }
    console.error("[api/upscale] unexpected error", error);
    return NextResponse.json(
      { error: "Unexpected server error while creating the job." },
      { status: 500, headers: NO_STORE },
    );
  }
}
