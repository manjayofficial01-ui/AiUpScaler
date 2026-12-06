import type { EngineMode, JobEnvelope, JobPhaseInfo, JobStatus, Phase, ResolutionPlan } from "@/lib/types";

export interface ServerJob {
  id: string;
  provider: string;
  providerLabel: string;
  mode: "client" | "remote";
  engine: EngineMode;
  plan: ResolutionPlan;
  estimatedMs: number;
  status: JobStatus;
  phase: Phase;
  progress: number;
  error: string | null;
  resultUrl: string | null;
  externalId: string | null;
  providerState: Record<string, string> | null;
  createdAt: number;
  updatedAt: number;
  finishedAt: number | null;
}

export const JOB_PHASES: JobPhaseInfo[] = [
  { id: "analyzing", label: "Analyzing structure" },
  { id: "upscaling", label: "Upscaling tensors" },
  { id: "faces", label: "Face recovery" },
  { id: "finalizing", label: "Finalizing" },
];

export const PHASE_PROGRESS: Record<Phase, number> = {
  analyzing: 6,
  upscaling: 58,
  faces: 18,
  finalizing: 18,
};

type JobRegistry = { jobs: Map<string, ServerJob> };

const globalRegistry = globalThis as unknown as { __luminaJobRegistry?: JobRegistry };

function registry(): JobRegistry {
  if (!globalRegistry.__luminaJobRegistry) {
    globalRegistry.__luminaJobRegistry = { jobs: new Map<string, ServerJob>() };
  }
  return globalRegistry.__luminaJobRegistry;
}

const JOB_TTL_MS = 1000 * 60 * 30;

export function purgeExpiredJobs() {
  const now = Date.now();
  for (const [id, job] of registry().jobs) {
    if (now - job.updatedAt > JOB_TTL_MS) registry().jobs.delete(id);
  }
}

export function createJob(input: {
  provider: string;
  providerLabel: string;
  mode: "client" | "remote";
  engine: EngineMode;
  plan: ResolutionPlan;
  estimatedMs: number;
  status?: JobStatus;
}): ServerJob {
  purgeExpiredJobs();
  const now = Date.now();
  const job: ServerJob = {
    id: crypto.randomUUID(),
    provider: input.provider,
    providerLabel: input.providerLabel,
    mode: input.mode,
    engine: input.engine,
    plan: input.plan,
    estimatedMs: input.estimatedMs,
    status: input.status ?? "queued",
    phase: "analyzing",
    progress: 2,
    error: null,
    resultUrl: null,
    externalId: null,
    providerState: null,
    createdAt: now,
    updatedAt: now,
    finishedAt: null,
  };
  registry().jobs.set(job.id, job);
  return job;
}

export function getJob(id: string): ServerJob | undefined {
  purgeExpiredJobs();
  return registry().jobs.get(id);
}

export function updateJob(id: string, patch: Partial<ServerJob>): ServerJob | undefined {
  const job = registry().jobs.get(id);
  if (!job) return undefined;
  Object.assign(job, patch, { updatedAt: Date.now() });
  if ((patch.status === "done" || patch.status === "error" || patch.status === "canceled") && !job.finishedAt) {
    job.finishedAt = Date.now();
  }
  return job;
}

export function toEnvelope(job: ServerJob): JobEnvelope {
  return {
    id: job.id,
    provider: job.provider,
    providerLabel: job.providerLabel,
    mode: job.mode,
    status: job.status,
    phase: job.phase,
    progress: job.progress,
    plan: job.plan,
    estimatedMs: job.estimatedMs,
    phases: JOB_PHASES,
    error: job.error,
    resultUrl: job.resultUrl,
    createdAt: job.createdAt,
  };
}

/** Progress phases weighted by the client's real pipeline checkpoints. */
export function phaseProgress(phase: Phase, ratio: number, faceEnabled: boolean): number {
  const weights: Record<Phase, [number, number]> = {
    analyzing: [0, 6],
    upscaling: [6, 64],
    faces: [70, 16],
    finalizing: [86, 14],
  };
  const [start, span] = weights[phase];
  const ratioClamped = Math.min(1, Math.max(0, ratio));
  if (!faceEnabled && phase !== "analyzing" && phase !== "upscaling") return Math.min(99, start + span * ratioClamped);
  return Math.min(99, Math.round(start + span * ratioClamped));
}
