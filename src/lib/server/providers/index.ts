import { getAiConfig, cachedModels } from "../ai-config";
import { demoProvider } from "./demo";
import { falProvider } from "./fal";
import { localProvider } from "./local";
import { createOpenAiCompatProvider, createOpenAiRuntime } from "./openai-compat";
import { replicateProvider } from "./replicate";
import type { UpscaleProvider } from "./types";

const openAiRuntime = createOpenAiRuntime(
  () => getAiConfig(),
  () => cachedModels() ?? [],
);

const openAiCompatProvider = createOpenAiCompatProvider(
  openAiRuntime,
  () => Boolean(getAiConfig()),
);

export const PROVIDERS: UpscaleProvider[] = [
  openAiCompatProvider,
  replicateProvider,
  falProvider,
  localProvider,
  demoProvider,
];

export function resolveProvider(requested?: string): UpscaleProvider {
  if (process.env.DEMO_MODE === "1") return demoProvider;

  const forced = (process.env.UPSCALE_PROVIDER || "").trim().toLowerCase();
  const id = (requested || forced || "auto").toLowerCase();

  if (id === "demo") return demoProvider;

  if (id !== "auto") {
    const provider = PROVIDERS.find((entry) => entry.id === id);
    if (provider?.available()) return provider;
    // Requested provider unavailable → transparent fallback.
    return demoProvider;
  }

  // OpenAI-compatible endpoints win the auto slot when configured (any key or
  // base URL), so a configured provider is never silently shadowed by demo.
  if (openAiCompatProvider.available()) return openAiCompatProvider;
  if (replicateProvider.available()) return replicateProvider;
  if (falProvider.available()) return falProvider;
  if (localProvider.available()) return localProvider;
  return demoProvider;
}

export function providerCatalog() {
  return PROVIDERS.map((provider) => ({
    id: provider.id,
    label: provider.label,
    mode: provider.mode,
    available: provider.available(),
    engines: provider.engines,
    detail: provider.detail,
  }));
}
