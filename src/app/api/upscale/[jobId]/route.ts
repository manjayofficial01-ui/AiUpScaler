import { NextResponse } from "next/server";
import { getJob, toEnvelope, updateJob } from "@/lib/server/jobs";
import { PROVIDERS } from "@/lib/server/providers";
import type { JobStatus } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const ALLOWED_PATCH: JobStatus[] = ["done", "error", "canceled"];

async function resolveRemote(jobId: string) {
  const job = getJob(jobId);
  if (!job) return null;
  if (job.mode !== "remote") return job;
  if (job.status === "done" || job.status === "error" || job.status === "canceled") return job;
  if (!job.externalId) return job;

  const provider = PROVIDERS.find((entry) => entry.id === job.provider);
  if (!provider) {
    return updateJob(job.id, { status: "error", error: "Unknown provider for this job." });
  }

  try {
    const result = await provider.poll(job);
    if (result.status === "done" && result.resultUrl) {
      return updateJob(job.id, {
        status: "done",
        progress: 100,
        phase: "finalizing",
        resultUrl: `/api/upscale/${job.id}/result`,
        providerState: { ...(job.providerState ?? {}), upstream: result.resultUrl },
      });
    }
    if (result.status === "error") {
      return updateJob(job.id, { status: "error", error: result.error ?? "Provider failed.", progress: 0 });
    }
    return updateJob(job.id, {
      status: "processing",
      phase: (result.progress ?? 0) > 55 ? "finalizing" : "upscaling",
      progress: Math.max(job.progress, Math.min(96, result.progress ?? job.progress)),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Provider poll failed.";
    return updateJob(job.id, { error: message, status: job.progress > 4 ? job.status : "error" });
  }
}

export async function GET(_request: Request, context: { params: Promise<{ jobId: string }> }) {
  const { jobId } = await context.params;
  const job = await resolveRemote(jobId);
  if (!job) return NextResponse.json({ error: "Job not found or expired." }, { status: 404 });
  return NextResponse.json({ job: toEnvelope(job) }, { headers: { "cache-control": "no-store" } });
}

export async function PATCH(request: Request, context: { params: Promise<{ jobId: string }> }) {
  const { jobId } = await context.params;
  const job = getJob(jobId);
  if (!job) return NextResponse.json({ error: "Job not found or expired." }, { status: 404 });

  const body = (await request.json().catch(() => null)) as
    | { status?: JobStatus; durationMs?: number; error?: string }
    | null;
  if (!body?.status || !ALLOWED_PATCH.includes(body.status)) {
    return NextResponse.json({ error: "Invalid job status." }, { status: 400 });
  }

  const updated = updateJob(jobId, {
    status: body.status,
    progress: body.status === "done" ? 100 : job.progress,
    phase: body.status === "done" ? "finalizing" : job.phase,
    error: body.status === "error" ? (body.error ?? "Processing failed.").slice(0, 400) : null,
  });

  return NextResponse.json({ job: updated ? toEnvelope(updated) : null });
}

export async function DELETE(_request: Request, context: { params: Promise<{ jobId: string }> }) {
  const { jobId } = await context.params;
  const job = getJob(jobId);
  if (!job) return NextResponse.json({ canceled: false, error: "Job not found." }, { status: 404 });

  if (job.status === "done" || job.status === "canceled") {
    return NextResponse.json({ canceled: false, status: job.status });
  }

  const provider = PROVIDERS.find((entry) => entry.id === job.provider);
  if (provider?.cancel) {
    await provider.cancel(job).catch(() => undefined);
  }
  const updated = updateJob(jobId, { status: "canceled", progress: 0, error: null });
  return NextResponse.json({ canceled: true, status: updated?.status ?? "canceled" });
}
