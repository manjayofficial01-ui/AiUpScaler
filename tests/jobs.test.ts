import assert from "node:assert/strict";
import { test } from "node:test";
import {
  JobCapacityError,
  MAX_ACTIVE_JOBS,
  MAX_JOBS,
  createJob,
  getJob,
  isTerminal,
  purgeExpiredJobs,
  toEnvelope,
  updateJob,
} from "../src/lib/server/jobs.ts";
import { localProvider } from "../src/lib/server/providers/local.ts";
import type { ResolutionPlan } from "../src/lib/types.ts";

const plan: ResolutionPlan = {
  sourceWidth: 960,
  sourceHeight: 540,
  width: 3840,
  height: 2160,
  scale: 4,
  modelScale: 4,
  finalResize: false,
  clamped: false,
  label: "4K UHD",
};

function newJob(mode: "client" | "remote" = "client") {
  return createJob({
    provider: mode === "client" ? "ondevice" : "local",
    providerLabel: mode === "client" ? "On-Device" : "Local",
    mode,
    engine: "faithful",
    plan,
    estimatedMs: 1000,
    status: "processing",
  });
}

test("a created job is retrievable and exposes a terminal flag", () => {
  const job = newJob();
  assert.equal(getJob(job.id)?.id, job.id);
  assert.equal(isTerminal(job), false);
  assert.equal(updateJob(job.id, { status: "done" })?.status, "done");
  assert.equal(isTerminal(getJob(job.id)!), true);
});

test("toEnvelope never leaks server-only fields", () => {
  const job = newJob("remote");
  updateJob(job.id, { externalId: "secret-id", providerState: { upstream: "https://cdn.test/a.png" } });
  const envelope = toEnvelope(getJob(job.id)!);
  assert.equal("externalId" in envelope, false);
  assert.equal("providerState" in envelope, false);
  assert.equal("providerLabel" in envelope, true);
});

test("unknown job ids are not found", () => {
  assert.equal(getJob("00000000-0000-0000-0000-000000000000"), undefined);
  assert.equal(updateJob("nope", { status: "done" }), undefined);
});

test("active jobs are capped", () => {
  // The registry is a process-wide singleton, so earlier tests may already
  // hold active jobs: fill until it refuses, then assert the ceiling.
  const created = [];
  let refused: unknown = null;
  try {
    for (let index = 0; index < MAX_ACTIVE_JOBS + 8; index += 1) created.push(newJob());
  } catch (error) {
    refused = error;
  }

  assert.ok(refused instanceof JobCapacityError, "expected the registry to refuse a new active job");
  assert.ok(created.length > 0 && created.length <= MAX_ACTIVE_JOBS, `created ${created.length}`);

  for (const job of created) updateJob(job.id, { status: "done" });
  assert.doesNotThrow(() => newJob());
});

test("finished jobs are evicted before the registry cap is hit", () => {
  // Fill past MAX_JOBS with finished work, then confirm creation still works.
  let guard = 0;
  while (guard < MAX_JOBS * 2) {
    const job = newJob();
    updateJob(job.id, { status: "error" });
    guard += 1;
  }
  purgeExpiredJobs();
  assert.doesNotThrow(() => newJob());
});

test("local provider refuses a status URL on another origin", async () => {
  process.env.LOCAL_INFERENCE_URL = "http://127.0.0.1:8000/infer";
  try {
    const result = await localProvider.poll({
      id: "job",
      provider: "local",
      providerLabel: "Local",
      mode: "remote",
      engine: "faithful",
      plan,
      estimatedMs: 1000,
      status: "processing",
      phase: "upscaling",
      progress: 10,
      error: null,
      resultUrl: null,
      externalId: "local",
      providerState: { statusUrl: "http://attacker.test/collect" },
      createdAt: Date.now(),
      updatedAt: Date.now(),
      finishedAt: null,
    });
    assert.equal(result.status, "error");
    assert.match(result.error ?? "", /no longer trusted/i);
  } finally {
    delete process.env.LOCAL_INFERENCE_URL;
  }
});

test("local provider refuses to poll when the endpoint is unconfigured", async () => {
  delete process.env.LOCAL_INFERENCE_URL;
  const result = await localProvider.poll({
    id: "job",
    provider: "local",
    providerLabel: "Local",
    mode: "remote",
    engine: "faithful",
    plan,
    estimatedMs: 1000,
    status: "processing",
    phase: "upscaling",
    progress: 10,
    error: null,
    resultUrl: null,
    externalId: "local",
    providerState: { statusUrl: "http://127.0.0.1:8000/status" },
    createdAt: Date.now(),
    updatedAt: Date.now(),
    finishedAt: null,
  });
  assert.equal(result.status, "error");
});
