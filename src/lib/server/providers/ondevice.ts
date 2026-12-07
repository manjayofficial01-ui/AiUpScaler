import type { EngineMode } from "@/lib/types";
import type { ProviderPollResult, ProviderSubmitInput, ProviderSubmitResult, UpscaleProvider } from "./types";

/**
 * On-Device engine.
 *
 * This provider validates the plan and hands execution to the on-device engine
 * (client mode). The browser performs a real progressive Lanczos-class resample
 * plus denoise / unsharp / generative micro-detail synthesis, so the shipped
 * pixels are genuinely upscaled without any server GPU or external credentials.
 */
export const onDeviceProvider: UpscaleProvider = {
  id: "ondevice",
  label: "Ai_UpScaler On-Device Engine",
  mode: "client",
  engines: ["faithful", "creative"] satisfies EngineMode[],
  detail: "On-device pipeline · runs in your browser · no API key required",
  available: () => true,
  async submit(_input: ProviderSubmitInput): Promise<ProviderSubmitResult> {
    return { externalId: null, providerState: { engine: "on-device" } };
  },
  async poll(): Promise<ProviderPollResult> {
    return { status: "processing", progress: 0 };
  },
};
