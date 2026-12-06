import { demoProvider } from "./demo";
import { falProvider } from "./fal";
import { localProvider } from "./local";
import { replicateProvider } from "./replicate";
import type { UpscaleProvider } from "./types";

export const PROVIDERS: UpscaleProvider[] = [demoProvider, replicateProvider, falProvider, localProvider];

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
