"use client";

import { create } from "zustand";
import type { AiConfigPublic } from "./ai/config";
import { ALLOWED_MIME, MAX_FILE_BYTES, MAX_IMAGES } from "./limits";
import { centeredCrop } from "./resolution";
import { cloneSettings, defaultSettings, PRESET_MAP } from "./presets";
import { toast } from "./toast";
import type {
  ApiConfig,
  AspectId,
  ExportPrefs,
  ImageItem,
  PresetId,
  Settings,
  Vec2,
  ViewMode,
} from "./types";

export { ALLOWED_MIME, MAX_FILE_BYTES, MAX_IMAGES };

interface ViewState {
  viewMode: ViewMode;
  fit: boolean;
  zoom: number;
  pan: Vec2;
  split: number;
  showOriginal: boolean;
  showFaces: boolean;
  panTool: boolean;
  cropTool: boolean;
  shortcutsEnabled: boolean;
  filmstripOpen: boolean;
  exportOpen: boolean;
  inspectorOpen: boolean;
  centerPending: boolean;
}

interface StudioState extends ViewState {
  images: ImageItem[];
  activeId: string | null;
  exportPrefs: ExportPrefs;
  apiConfig: ApiConfig | null;
  configError: boolean;
  aiConfig: AiConfigPublic | null;
  aiPresets: AiEndpointPresetSummary[];
  preferredProvider: string;

  addFiles: (files: File[]) => Promise<void>;
  removeImage: (id: string) => void;
  clearAll: () => void;
  setActive: (id: string) => void;
  patchImage: (id: string, patch: Partial<ImageItem>) => void;
  patchSettings: (id: string, patch: Partial<Settings>) => void;
  applyPreset: (id: string, preset: PresetId) => void;
  copySettingsToAll: () => void;
  setView: (patch: Partial<ViewState>) => void;
  zoomTo: (scale: number | null) => void;
  setExportPrefs: (patch: Partial<ExportPrefs>) => void;
  setCropAspect: (id: string, aspect: AspectId) => void;
  setCrop: (id: string, crop: ImageItem["crop"]) => void;
  setApiConfig: (config: ApiConfig | null) => void;
  setConfigError: (error: boolean) => void;
  setAiConfig: (config: AiConfigPublic | null, presets?: AiEndpointPresetSummary[]) => void;
  setPreferredProvider: (provider: string) => void;
}

export interface AiEndpointPresetSummary {
  id: string;
  label: string;
  baseUrl: string;
  needsKey: boolean;
  local: boolean;
  detail: string;
  model?: string;
  visionModel?: string;
}

function createItem(file: File, width: number, height: number, settings: Settings): ImageItem {
  return {
    id: crypto.randomUUID(),
    name: file.name || "image",
    size: file.size,
    type: file.type || "image/png",
    width,
    height,
    originalUrl: URL.createObjectURL(file),
    resultUrl: null,
    resultBlob: null,
    resultWidth: null,
    resultHeight: null,
    status: "queued",
    phase: null,
    progress: 0,
    error: null,
    jobId: null,
    provider: null,
    durationMs: null,
    faces: [],
    facesScanned: false,
    crop: null,
    cropAspect: "free",
    settings,
  };
}

async function readDimensions(file: File): Promise<{ width: number; height: number }> {
  try {
    const bitmap = await createImageBitmap(file);
    const dimensions = { width: bitmap.width, height: bitmap.height };
    bitmap.close();
    return dimensions;
  } catch {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const image = new Image();
      image.onload = () => {
        resolve({ width: image.naturalWidth, height: image.naturalHeight });
        URL.revokeObjectURL(url);
      };
      image.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("decode-failed"));
      };
      image.src = url;
    });
  }
}

function isAcceptable(file: File) {
  if ((ALLOWED_MIME as readonly string[]).includes(file.type)) return true;
  return /\.(png|jpe?g|webp|avif)$/i.test(file.name);
}

export const useStudio = create<StudioState>((set, get) => ({
  images: [],
  activeId: null,
  exportPrefs: { format: "png", quality: 92, dpi: true },
  apiConfig: null,
  configError: false,
  aiConfig: null,
  aiPresets: [],
  preferredProvider: "auto",

  viewMode: "split",
  fit: true,
  zoom: 1,
  pan: { x: 0, y: 0 },
  split: 50,
  showOriginal: false,
  showFaces: false,
  panTool: false,
  cropTool: false,
  shortcutsEnabled: true,
  filmstripOpen: true,
  exportOpen: false,
  inspectorOpen: false,
  centerPending: false,

  async addFiles(files) {
    const current = get();
    const room = MAX_IMAGES - current.images.length;
    if (room <= 0) {
      toast({ variant: "error", title: "Batch is full", description: `Up to ${MAX_IMAGES} images per batch.` });
      return;
    }

    const accepted: ImageItem[] = [];
    const candidates = files.slice(0, room);
    if (files.length > candidates.length) {
      toast({
        title: "Some files were skipped",
        description: `This batch holds ${MAX_IMAGES} images.`,
      });
    }

    const active = current.images.find((image) => image.id === current.activeId);
    const seedSettings = active ? cloneSettings(active.settings) : defaultSettings();

    for (const file of candidates) {
      if (!isAcceptable(file)) {
        toast({
          variant: "error",
          title: "Unsupported file",
          description: `${file.name} — use PNG, JPG, WebP or AVIF.`,
        });
        continue;
      }
      if (file.size > MAX_FILE_BYTES) {
        toast({
          variant: "error",
          title: "File too large",
          description: `${file.name} is ${(file.size / (1024 * 1024)).toFixed(1)}MB. Limit is 25MB.`,
        });
        continue;
      }
      try {
        const { width, height } = await readDimensions(file);
        if (width < 16 || height < 16) {
          toast({ variant: "error", title: "Image too small", description: `${file.name} is ${width}×${height}.` });
          continue;
        }
        accepted.push(createItem(file, width, height, cloneSettings(seedSettings)));
      } catch {
        toast({ variant: "error", title: "Could not read image", description: file.name });
      }
    }

    if (!accepted.length) return;
    set((state) => ({
      images: [...state.images, ...accepted],
      activeId: state.activeId ?? accepted[0].id,
      fit: state.activeId ? state.fit : true,
      split: 50,
    }));
  },

  removeImage(id) {
    const item = get().images.find((entry) => entry.id === id);
    if (item) {
      URL.revokeObjectURL(item.originalUrl);
      if (item.resultUrl) URL.revokeObjectURL(item.resultUrl);
    }
    set((state) => {
      const images = state.images.filter((entry) => entry.id !== id);
      const activeId = state.activeId === id ? (images[0]?.id ?? null) : state.activeId;
      return { images, activeId, fit: true, split: 50 };
    });
  },

  clearAll() {
    for (const item of get().images) {
      URL.revokeObjectURL(item.originalUrl);
      if (item.resultUrl) URL.revokeObjectURL(item.resultUrl);
    }
    set({ images: [], activeId: null, fit: true, zoom: 1, pan: { x: 0, y: 0 } });
  },

  setActive(id) {
    if (get().activeId === id) return;
    set({ activeId: id, fit: true, split: 50, showOriginal: false });
  },

  patchImage(id, patch) {
    set((state) => ({
      images: state.images.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    }));
  },

  patchSettings(id, patch) {
    set((state) => ({
      images: state.images.map((item) =>
        item.id === id ? { ...item, settings: { ...item.settings, ...patch } } : item,
      ),
    }));
  },

  applyPreset(id, preset) {
    const definition = PRESET_MAP[preset];
    if (!definition) return;
    set((state) => ({
      images: state.images.map((item) =>
        item.id === id
          ? { ...item, settings: { ...item.settings, ...definition.patch, preset } }
          : item,
      ),
    }));
  },

  copySettingsToAll() {
    const state = get();
    const active = state.images.find((item) => item.id === state.activeId);
    if (!active) return;
    const snapshot = cloneSettings(active.settings);
    set({
      images: state.images.map((item) => ({ ...item, settings: cloneSettings(snapshot) })),
    });
    toast({
      title: "Settings copied",
      description: `Applied to ${state.images.length} image${state.images.length === 1 ? "" : "s"}.`,
      variant: "success",
    });
  },

  setView(patch) {
    set(patch);
  },

  zoomTo(scale) {
    if (scale === null) {
      set({ fit: true, centerPending: false });
      return;
    }
    set({ fit: false, zoom: scale, centerPending: true });
  },

  setExportPrefs(patch) {
    set((state) => ({ exportPrefs: { ...state.exportPrefs, ...patch } }));
  },

  setCropAspect(id, aspect) {
    const item = get().images.find((entry) => entry.id === id);
    if (!item) return;
    if (aspect === "free") {
      set((state) => ({
        images: state.images.map((entry) =>
          entry.id === id ? { ...entry, cropAspect: aspect, crop: null } : entry,
        ),
      }));
      return;
    }
    const crop = centeredCrop(item.width, item.height, aspect);
    set((state) => ({
      images: state.images.map((entry) =>
        entry.id === id ? { ...entry, cropAspect: aspect, crop } : entry,
      ),
    }));
  },

  setCrop(id, crop) {
    set((state) => ({
      images: state.images.map((entry) => (entry.id === id ? { ...entry, crop } : entry)),
    }));
  },

  setApiConfig(config) {
    set({ apiConfig: config, configError: false });
  },

  setConfigError(error) {
    set({ configError: error });
  },

  setAiConfig(config, presets) {
    set((state) => ({
      aiConfig: config,
      aiPresets: presets ?? state.aiPresets,
    }));
  },

  setPreferredProvider(provider) {
    set({ preferredProvider: provider });
  },
}));

export function useActiveImage(): ImageItem | null {
  return useStudio((state) => state.images.find((item) => item.id === state.activeId) ?? null);
}
