import type { EngineMode, ResolutionPlan, Settings } from "@/lib/types";
import type { ServerJob } from "../jobs";

export interface ProviderSubmitInput {
  engine: EngineMode;
  settings: Settings;
  plan: ResolutionPlan;
  image: { mime: string; dataUrl: string } | null;
}

export interface ProviderSubmitResult {
  externalId: string | null;
  providerState?: Record<string, string> | null;
  /** Some endpoints return the result synchronously. */
  resultUrl?: string | null;
}

export interface ProviderPollResult {
  status: "processing" | "done" | "error";
  progress?: number;
  resultUrl?: string | null;
  error?: string | null;
}

export interface UpscaleProvider {
  id: string;
  label: string;
  mode: "client" | "remote";
  engines: EngineMode[];
  detail: string;
  available(): boolean;
  submit(input: ProviderSubmitInput): Promise<ProviderSubmitResult>;
  poll(job: ServerJob): Promise<ProviderPollResult>;
  cancel?(job: ServerJob): Promise<void>;
}

export class ProviderError extends Error {
  readonly status: number;

  constructor(message: string, status = 502) {
    super(message);
    this.name = "ProviderError";
    this.status = status;
  }
}

export function requireImage(input: ProviderSubmitInput) {
  if (!input.image?.dataUrl) {
    throw new ProviderError("This provider needs the source image uploaded with the job.", 400);
  }
  return input.image;
}
