"use client";

import {
  TriangleAlert,
  ArrowRight,
  Check,
  Copy,
  LoaderCircle,
  Lock,
  ScanFace,
  ShieldCheck,
  SlidersHorizontal,
  Sparkles,
  LockOpen,
  WandSparkles,
  X,
} from "lucide-react";
import { useMemo } from "react";
import { cancelUpscale, startUpscale } from "@/lib/client-job";
import { AiPanel } from "./AiPanel";
import { faceRecoveryConflict, PRESET_MAP } from "@/lib/presets";
import { cropDimensions, estimateDuration, planForImage } from "@/lib/resolution";
import { useActiveImage, useStudio } from "@/lib/store";
import type { Settings } from "@/lib/types";
import { clamp, cn, formatDuration, formatMegapixels, formatScale } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Chip, NumberInput, SliderRow, SwitchRow } from "@/components/ui/control";
import { Section } from "@/components/ui/section";
import { PresetGrid } from "./PresetGrid";

const TARGET_STEPS = [
  { mode: "2x" as const, label: "2×" },
  { mode: "4x" as const, label: "4×" },
  { mode: "8x" as const, label: "8×" },
];

function even(value: number) {
  const rounded = Math.max(64, Math.round(value));
  return rounded % 2 === 0 ? rounded : rounded + 1;
}

/** Docked on desktop, a full-height off-canvas drawer below `lg`.
 *
 * The drawer is fixed to the viewport (not the `main` box) so it always
 * covers the filmstrip on mobile — its own scroll area can never slide
 * under the batch bar, and no page-level scroll can displace it.
 */
function panelClassName(open: boolean) {
  return cn(
    "z-40 flex w-[348px] max-w-[92vw] shrink-0 flex-col border-l border-line bg-ink-900/95 backdrop-blur-xl",
    "max-lg:fixed max-lg:inset-y-0 max-lg:right-0 max-lg:shadow-panel max-lg:transition-transform max-lg:duration-300",
    open ? "max-lg:translate-x-0" : "max-lg:translate-x-full",
    "lg:static lg:translate-x-0",
  );
}

function PanelClose({ onClose }: { onClose: () => void }) {
  return (
    <button
      type="button"
      onClick={onClose}
      aria-label="Close inspector"
      className="absolute right-2 top-2 z-10 rounded-md p-1.5 text-zinc-500 transition-colors hover:bg-white/5 hover:text-zinc-200 lg:hidden"
    >
      <X className="h-4 w-4" />
    </button>
  );
}

export function InspectorPanel() {
  const image = useActiveImage();
  const patchSettings = useStudio((state) => state.patchSettings);
  const applyPreset = useStudio((state) => state.applyPreset);
  const copySettingsToAll = useStudio((state) => state.copySettingsToAll);
  const inspectorOpen = useStudio((state) => state.inspectorOpen);
  const setView = useStudio((state) => state.setView);

  const plan = useMemo(
    () =>
      image
        ? planForImage({ width: image.width, height: image.height, crop: image.crop, settings: image.settings })
        : null,
    [image],
  );

  if (!image || !plan) {
    return (
      <aside className={panelClassName(inspectorOpen)}>
        <PanelClose onClose={() => setView({ inspectorOpen: false })} />
        <div className="flex flex-1 flex-col items-center justify-center gap-3 px-8 text-center">
          <div className="grid h-11 w-11 place-items-center rounded-xl border border-line bg-ink-850 text-zinc-500">
            <SlidersHorizontal className="h-4 w-4" />
          </div>
          <p className="text-[12px] font-medium text-zinc-300">Inspector idle</p>
          <p className="max-w-[230px] text-[11px] leading-relaxed text-zinc-500">
            Drop a frame onto the canvas to unlock presets, engine modes, resolution targets and face recovery.
          </p>
        </div>
        <div className="border-t border-line p-4">
          <AiPanel hasImage={false} />
          <div className="mt-3 rounded-lg border border-line-soft bg-ink-850/60 p-3">
            <p className="text-[9px] uppercase tracking-[0.16em] text-zinc-600">Engines</p>
            <div className="mt-2 space-y-2 text-[10px] text-zinc-500">
              <p className="flex items-center gap-1.5">
                <ShieldCheck className="h-3 w-3 text-accent" /> Faithful — structure, text and faces preserved
              </p>
              <p className="flex items-center gap-1.5">
                <WandSparkles className="h-3 w-3 text-creative" /> Creative — generative micro-detail synthesis
              </p>
            </div>
          </div>
        </div>
      </aside>
    );
  }

  const settings = image.settings;
  const target = settings.target;
  const dims = cropDimensions(image.width, image.height, image.crop);
  const aspect = dims.width / Math.max(1, dims.height);
  const processing = image.status === "processing";
  const estimate = estimateDuration(plan, settings);
  const conflict = faceRecoveryConflict(settings);
  const preset = PRESET_MAP[settings.preset];
  const patch = (next: Partial<Settings>) => patchSettings(image.id, next);
  const patchTarget = (next: Partial<Settings["target"]>) =>
    patchSettings(image.id, { target: { ...target, ...next } });

  const primaryLabel =
    target.mode === "4k"
      ? "Upscale to 4K"
      : target.mode === "custom"
        ? `Upscale to ${plan.width}×${plan.height}`
        : `Upscale ${target.mode.toUpperCase()}`;

  return (
    <aside className={panelClassName(inspectorOpen)}>
      <PanelClose onClose={() => setView({ inspectorOpen: false })} />
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-4">
        <div className="flex items-center justify-between">
          <div className="min-w-0">
            <p className="text-[9px] uppercase tracking-[0.18em] text-zinc-600">Configuration</p>
            <p className="mt-0.5 truncate text-[11px] font-medium text-zinc-300">
              {preset?.name ?? "Custom recipe"}
              <span className="ml-1.5 text-[9px] font-normal text-zinc-600">
                {settings.engine === "faithful" ? "faithful" : "creative"}
              </span>
            </p>
          </div>
          <Button variant="ghost" size="sm" onClick={copySettingsToAll} title="Copy settings to every frame">
            <Copy className="h-3 w-3" />
            Copy to all
          </Button>
        </div>

        <AiPanel hasImage />

        <Section title="Quick presets" hint="tuned recipes">
          <PresetGrid active={settings.preset} onSelect={(next) => applyPreset(image.id, next)} />
        </Section>

        <Section title="Engine mode">
          <div className="grid grid-cols-2 gap-1 rounded-xl border border-line bg-ink-950/50 p-1">
            <button
              type="button"
              onClick={() => patch({ engine: "faithful" })}
              className={cn(
                "rounded-lg px-2.5 py-2 text-left transition-all",
                settings.engine === "faithful"
                  ? "bg-accent/10 ring-1 ring-accent/35"
                  : "hover:bg-white/[0.04]",
              )}
            >
              <span
                className={cn(
                  "flex items-center gap-1.5 text-[11px] font-semibold",
                  settings.engine === "faithful" ? "text-accent" : "text-zinc-300",
                )}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                Faithful
              </span>
              <span className="mt-1 block text-[9px] leading-tight text-zinc-500">
                Preserves structure, text and identity
              </span>
            </button>
            <button
              type="button"
              onClick={() => patch({ engine: "creative" })}
              className={cn(
                "rounded-lg px-2.5 py-2 text-left transition-all",
                settings.engine === "creative"
                  ? "bg-creative/12 ring-1 ring-creative/40"
                  : "hover:bg-white/[0.04]",
              )}
            >
              <span
                className={cn(
                  "flex items-center gap-1.5 text-[11px] font-semibold",
                  settings.engine === "creative" ? "text-creative" : "text-zinc-300",
                )}
              >
                <WandSparkles className="h-3.5 w-3.5" />
                Creative
              </span>
              <span className="mt-1 block text-[9px] leading-tight text-zinc-500">
                Synthesizes new micro-detail
              </span>
            </button>
          </div>
        </Section>

        <Section title="Target resolution">
          <button
            type="button"
            onClick={() => patchTarget({ mode: "4k" })}
            className={cn(
              "flex w-full items-center justify-between rounded-lg border px-2.5 py-2 transition-all",
              target.mode === "4k"
                ? "border-accent/45 bg-accent/[0.08]"
                : "border-line bg-ink-850/60 hover:border-line-strong",
            )}
          >
            <span className="flex items-center gap-2">
              <Sparkles className={cn("h-3.5 w-3.5", target.mode === "4k" ? "text-accent" : "text-zinc-500")} />
              <span className="text-left">
                <span className="block text-[11px] font-semibold text-zinc-100">4K UHD (3840px)</span>
                <span className="block text-[9px] text-zinc-500">Auto-calculates the exact scale factor</span>
              </span>
            </span>
            {target.mode === "4k" ? <Check className="h-3.5 w-3.5 text-accent" /> : null}
          </button>

          <div className="grid grid-cols-4 gap-1.5">
            {TARGET_STEPS.map((step) => (
              <button
                key={step.mode}
                type="button"
                onClick={() => patchTarget({ mode: step.mode })}
                className={cn(
                  "rounded-lg border py-1.5 font-mono text-[11px] transition-all",
                  target.mode === step.mode
                    ? "border-accent/45 bg-accent/[0.08] text-accent"
                    : "border-line bg-ink-850/60 text-zinc-400 hover:border-line-strong hover:text-zinc-200",
                )}
              >
                {step.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => patchTarget({ mode: "custom", customW: plan.width, customH: plan.height })}
              className={cn(
                "rounded-lg border py-1.5 text-[10px] transition-all",
                target.mode === "custom"
                  ? "border-accent/45 bg-accent/[0.08] text-accent"
                  : "border-line bg-ink-850/60 text-zinc-400 hover:border-line-strong hover:text-zinc-200",
              )}
            >
              Custom
            </button>
          </div>

          {target.mode === "custom" ? (
            <div className="grid grid-cols-[1fr_auto_1fr] items-end gap-1.5">
              <NumberInput
                label="Width"
                value={target.customW}
                onChange={(value) => {
                  const width = even(clamp(value, 64, 8192));
                  patchTarget({
                    customW: width,
                    customH: target.lock ? even(width / aspect) : target.customH,
                  });
                }}
              />
              <button
                type="button"
                onClick={() => patchTarget({ lock: !target.lock })}
                aria-pressed={target.lock}
                aria-label={target.lock ? "LockOpen aspect ratio" : "Lock aspect ratio"}
                className={cn(
                  "mb-0.5 grid h-8 w-7 place-items-center rounded-md border transition-colors",
                  target.lock
                    ? "border-accent/35 bg-accent/10 text-accent"
                    : "border-line bg-ink-850 text-zinc-500",
                )}
              >
                {target.lock ? <Lock className="h-3 w-3" /> : <LockOpen className="h-3 w-3" />}
              </button>
              <NumberInput
                label="Height"
                value={target.customH}
                onChange={(value) => {
                  const height = even(clamp(value, 64, 8192));
                  patchTarget({
                    customH: height,
                    customW: target.lock ? even(height * aspect) : target.customW,
                  });
                }}
              />
            </div>
          ) : null}

          <div className="rounded-lg border border-line bg-ink-950/50 p-2.5">
            <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
              <span className="text-zinc-500">
                {dims.width} × {dims.height}
              </span>
              <ArrowRight className="h-3 w-3 shrink-0 text-zinc-600" />
              <span className="font-semibold text-accent">
                {plan.width} × {plan.height}
              </span>
              <Chip tone="accent">{plan.label}</Chip>
            </div>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 font-mono text-[9px] text-zinc-500">
              <span>{formatScale(plan.scale)} scale</span>
              <span>·</span>
              <span>{plan.modelScale}× model</span>
              <span>·</span>
              <span>{plan.finalResize ? "Lanczos finalize" : "native"}</span>
              <span>·</span>
              <span>{formatMegapixels(plan.width, plan.height)}</span>
            </div>
            {plan.clamped ? (
              <p className="mt-1.5 flex items-start gap-1 text-[9px] leading-snug text-warn">
                <TriangleAlert className="mt-[1px] h-2.5 w-2.5 shrink-0" />
                Clamped to studio limits (8192px edge / 40MP).
              </p>
            ) : null}
          </div>
        </Section>

        <Section title="Faithful controls">
          <SliderRow label="Denoise strength" value={settings.denoise} onChange={(denoise) => patch({ denoise })} />
          <SliderRow label="Sharpen" value={settings.sharpen} onChange={(sharpen) => patch({ sharpen })} />
          <SwitchRow
            label="Compression artifact removal"
            description="Rebuilds blocking from JPEG / WebP sources."
            checked={settings.decompress}
            onChange={(decompress) => patch({ decompress })}
          />
        </Section>

        {settings.engine === "creative" ? (
          <Section
            title="Creative controls"
            action={<Chip tone="creative">generative</Chip>}
            className="animate-fade-in"
          >
            <SliderRow
              label="Creativity"
              value={settings.creativity}
              onChange={(creativity) => patch({ creativity })}
              accent="creative"
              hint={conflict ? "Above 60 pauses face recovery." : "How much new micro-detail is synthesized."}
            />
            <SliderRow
              label="Resemblance"
              value={settings.resemblance}
              onChange={(resemblance) => patch({ resemblance })}
              accent="creative"
              hint="Pulls the render back toward the source frame."
            />
            <SliderRow
              label="HDR / local contrast"
              value={settings.hdr}
              onChange={(hdr) => patch({ hdr })}
              accent="creative"
            />
            <SliderRow
              label="Fractality"
              value={settings.fractality}
              onChange={(fractality) => patch({ fractality })}
              accent="creative"
              hint="Controls fractal-style texture octaves."
            />
            <label className="block">
              <span className="mb-1 flex items-center justify-between text-[11px] font-medium text-zinc-400">
                Guidance prompt
                <span className="font-mono text-[9px] text-zinc-600">{settings.prompt.length}/180</span>
              </span>
              <textarea
                value={settings.prompt}
                onChange={(event) => patch({ prompt: event.target.value.slice(0, 180) })}
                placeholder="sharp skin pores, natural fabric weave, studio lighting"
                rows={2}
                className="w-full resize-none rounded-lg border border-line bg-ink-950/60 px-2.5 py-2 text-[11px] leading-relaxed text-zinc-200 outline-none transition-colors placeholder:text-zinc-600 focus:border-creative/50"
              />
            </label>
            <p className="text-[9px] leading-snug text-zinc-600">
              The prompt seeds detail synthesis and is forwarded to remote creative models.
            </p>
          </Section>
        ) : null}

        <Section
          title="Face recovery"
          action={
            <span className="flex items-center gap-1 text-[9px] text-zinc-500">
              <ScanFace className="h-3 w-3" />
              {image.faces.length} mapped
            </span>
          }
        >
          <SwitchRow
            label="Face recovery module"
            description="Re-details face regions separately from the rest of the frame."
            checked={settings.faceRecovery}
            disabled={conflict}
            onChange={(faceRecovery) => patch({ faceRecovery })}
          />
          <SliderRow
            label="Face recovery strength"
            value={settings.faceStrength}
            onChange={(faceStrength) => patch({ faceStrength })}
            disabled={!settings.faceRecovery || conflict}
          />
          {conflict ? (
            <div className="flex gap-2 rounded-lg border border-warn/25 bg-warn/[0.07] p-2">
              <TriangleAlert className="mt-[1px] h-3 w-3 shrink-0 text-warn" />
              <p className="text-[10px] leading-snug text-warn/90">
                Face recovery is paused above 60 creativity to avoid generative drift. Lower creativity to
                re-enable it.
              </p>
            </div>
          ) : null}
        </Section>
      </div>

      <div className="shrink-0 border-t border-line bg-ink-900/95 p-3">
        <div className="mb-2 flex items-center justify-between font-mono text-[10px] text-zinc-500">
          <span className="flex items-center gap-1.5">
            <span className="h-1.5 w-1.5 rounded-full bg-accent/70" />
            est. {formatDuration(estimate)}
          </span>
          <span>
            {plan.width} × {plan.height}
          </span>
        </div>

        {processing ? (
          <div className="flex gap-1.5">
            <Button variant="secondary" size="lg" className="flex-1" disabled>
              <LoaderCircle className="h-4 w-4 animate-spin text-accent" />
              {Math.round(image.progress)}% processing
            </Button>
            <Button variant="danger" size="lg" onClick={() => void cancelUpscale(image.id)}>
              Cancel
            </Button>
          </div>
        ) : (
          <Button
            variant="primary"
            size="lg"
            className="w-full"
            onClick={() => void startUpscale(image.id)}
          >
            <Sparkles className="h-4 w-4" />
            {primaryLabel}
            <span className="ml-auto rounded bg-ink-950/12 px-1.5 py-0.5 font-mono text-[10px] text-ink-950/70">
              {formatScale(plan.scale)}
            </span>
          </Button>
        )}

        <div className="mt-2 flex items-center justify-between text-[9px] text-zinc-600">
          <span className="truncate">Settings are stored per frame</span>
          {image.durationMs ? (
            <span className="font-mono text-zinc-500">last render {formatDuration(image.durationMs)}</span>
          ) : null}
        </div>
      </div>
    </aside>
  );
}
