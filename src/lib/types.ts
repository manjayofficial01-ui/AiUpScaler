export type EngineMode = "faithful" | "creative";
export type TargetMode = "4k" | "2x" | "4x" | "8x" | "custom";
export type PresetId = "photography" | "portrait" | "product" | "digital-art" | "restoration";
export type ViewMode = "split" | "side" | "single";
export type AspectId = "free" | "1:1" | "4:5" | "3:2" | "16:9" | "9:16";
export type ExportFormat = "png" | "webp" | "jpg";
export type JobStatus = "queued" | "processing" | "done" | "error" | "canceled";
export type Phase = "analyzing" | "upscaling" | "faces" | "finalizing";

export interface Vec2 {
  x: number;
  y: number;
}

export interface TargetConfig {
  mode: TargetMode;
  customW: number;
  customH: number;
  lock: boolean;
}

export interface Settings {
  preset: PresetId;
  engine: EngineMode;
  target: TargetConfig;
  denoise: number;
  sharpen: number;
  decompress: boolean;
  creativity: number;
  resemblance: number;
  hdr: number;
  fractality: number;
  prompt: string;
  faceRecovery: boolean;
  faceStrength: number;
}

/** Normalized (0..1) region of the source image. */
export interface CropRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Normalized face box detected on the source image. */
export interface FaceBox {
  x: number;
  y: number;
  w: number;
  h: number;
  score: number;
}

export interface ResolutionPlan {
  sourceWidth: number;
  sourceHeight: number;
  width: number;
  height: number;
  /** Exact requested scale factor (target / source). */
  scale: number;
  /** Inference multiplier the model would run at (1/2/4/8). */
  modelScale: number;
  /** True when a final Lanczos-class resize lands on exact target dims. */
  finalResize: boolean;
  clamped: boolean;
  label: string;
}

export interface ExportPrefs {
  format: ExportFormat;
  quality: number;
  dpi: boolean;
}

export interface ImageItem {
  id: string;
  name: string;
  size: number;
  type: string;
  width: number;
  height: number;
  originalUrl: string;
  resultUrl: string | null;
  resultBlob: Blob | null;
  resultWidth: number | null;
  resultHeight: number | null;
  status: JobStatus;
  phase: Phase | null;
  progress: number;
  error: string | null;
  jobId: string | null;
  provider: string | null;
  durationMs: number | null;
  faces: FaceBox[];
  facesScanned: boolean;
  crop: CropRect | null;
  cropAspect: AspectId;
  settings: Settings;
}

export interface ProviderInfo {
  id: string;
  label: string;
  mode: "client" | "remote";
  available: boolean;
  engines: EngineMode[];
  detail: string;
}

export interface ApiConfig {
  defaultProvider: string;
  providers: ProviderInfo[];
  limits: {
    maxEdge: number;
    maxPixels: number;
    maxFileBytes: number;
    allowedMime: string[];
  };
}

export interface JobPhaseInfo {
  id: Phase;
  label: string;
}

export interface JobEnvelope {
  id: string;
  provider: string;
  providerLabel: string;
  mode: "client" | "remote";
  status: JobStatus;
  phase: Phase;
  progress: number;
  plan: ResolutionPlan;
  estimatedMs: number;
  phases: JobPhaseInfo[];
  error: string | null;
  resultUrl: string | null;
  createdAt: number;
}

export interface UpscaleRequest {
  provider?: string;
  engine: EngineMode;
  settings: Settings;
  source: { name: string; mime: string; width: number; height: number };
  crop?: CropRect | null;
  upload?: string;
}
