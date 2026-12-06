import type { EngineMode, PresetId, Settings } from "./types";

export interface PresetDef {
  id: PresetId;
  name: string;
  hint: string;
  engine: EngineMode;
  patch: Partial<Settings>;
}

export const PRESETS: PresetDef[] = [
  {
    id: "photography",
    name: "Photography",
    hint: "Natural texture, crisp edges",
    engine: "faithful",
    patch: {
      engine: "faithful",
      denoise: 24,
      sharpen: 38,
      decompress: true,
      faceRecovery: false,
    },
  },
  {
    id: "portrait",
    name: "Portrait",
    hint: "Skin-safe faces, soft falloff",
    engine: "faithful",
    patch: {
      engine: "faithful",
      denoise: 30,
      sharpen: 20,
      decompress: true,
      faceRecovery: true,
      faceStrength: 85,
      creativity: 22,
    },
  },
  {
    id: "product",
    name: "Product / E-com",
    hint: "Studio-clean, razor edges",
    engine: "faithful",
    patch: {
      engine: "faithful",
      denoise: 10,
      sharpen: 55,
      decompress: false,
      faceRecovery: false,
    },
  },
  {
    id: "digital-art",
    name: "Digital Art / Anime",
    hint: "Generative line and texture",
    engine: "creative",
    patch: {
      engine: "creative",
      denoise: 6,
      sharpen: 24,
      decompress: false,
      creativity: 55,
      resemblance: 65,
      hdr: 28,
      fractality: 45,
      faceRecovery: false,
      prompt: "crisp line art, painterly micro texture, cinematic rim light",
    },
  },
  {
    id: "restoration",
    name: "Old Photo",
    hint: "Heavy denoise + face repair",
    engine: "faithful",
    patch: {
      engine: "faithful",
      denoise: 65,
      sharpen: 28,
      decompress: true,
      faceRecovery: true,
      faceStrength: 70,
      creativity: 18,
    },
  },
];

export const PRESET_MAP: Record<PresetId, PresetDef> = PRESETS.reduce(
  (acc, preset) => ({ ...acc, [preset.id]: preset }),
  {} as Record<PresetId, PresetDef>,
);

export function defaultSettings(): Settings {
  return {
    preset: "photography",
    engine: "faithful",
    target: { mode: "4k", customW: 3840, customH: 2160, lock: true },
    denoise: 22,
    sharpen: 35,
    decompress: true,
    creativity: 25,
    resemblance: 70,
    hdr: 20,
    fractality: 10,
    prompt: "",
    faceRecovery: false,
    faceStrength: 80,
  };
}

export function cloneSettings(settings: Settings): Settings {
  return { ...settings, target: { ...settings.target } };
}

/** Face recovery is force-disabled above 60 creativity (generative conflict). */
export function isFaceRecoveryActive(settings: Settings): boolean {
  return settings.faceRecovery && settings.creativity <= 60;
}

export function faceRecoveryConflict(settings: Settings): boolean {
  return settings.faceRecovery && settings.creativity > 60;
}
