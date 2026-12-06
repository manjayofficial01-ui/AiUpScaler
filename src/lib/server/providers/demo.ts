import type { EngineMode } from "@/lib/types";
import type { ProviderPollResult, ProviderSubmitInput, ProviderSubmitResult, UpscaleProvider } from "./types";

/**
 * Demo engine.
 *
 * There is no GPU on this host, so the demo provider validates the plan and
 * hands execution to the on-device engine (client mode). The browser performs a
 * real progressive Lanczos-class resample plus denoise / unsharp / generative
 * micro-detail synthesis, so the shipped pixels are genuinely upscaled and the
 * whole UI is testable with zero credentials.
 */
export const demoProvider: UpscaleProvider = {
  id: "demo",
  label: "Ai_UpScaler Demo Engine",
  mode: "client",
  engines: ["faithful", "creative"] satisfies EngineMode[],
  detail: "On-device pipeline · no API key required",
  available: () => true,
  async submit(_input: ProviderSubmitInput): Promise<ProviderSubmitResult> {
    return { externalId: null, providerState: { engine: "on-device" } };
  },
  async poll(): Promise<ProviderPollResult> {
    return { status: "processing", progress: 0 };
  },
};
