"use client";

import { Check, LoaderCircle, X } from "lucide-react";
import { cancelUpscale } from "@/lib/client-job";
import { isFaceRecoveryActive } from "@/lib/presets";
import { useActiveImage } from "@/lib/store";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import type { Phase } from "@/lib/types";

const STEPS: { id: Phase; label: string }[] = [
  { id: "analyzing", label: "Analyzing structure" },
  { id: "upscaling", label: "Upscaling" },
  { id: "faces", label: "Face recovery" },
  { id: "finalizing", label: "Finalizing" },
];

export function ProcessingOverlay() {
  const image = useActiveImage();
  if (!image || image.status !== "processing") return null;

  const faceActive = isFaceRecoveryActive(image.settings);
  const steps = faceActive ? STEPS : STEPS.filter((step) => step.id !== "faces");
  const currentIndex = Math.max(0, steps.findIndex((step) => step.id === image.phase));
  const progress = Math.min(99, Math.max(2, image.progress));

  return (
    <div className="pointer-events-none absolute bottom-5 left-1/2 z-30 w-[360px] max-w-[calc(100%-32px)] -translate-x-1/2 animate-slide-up">
      <div
        onPointerDown={(event) => event.stopPropagation()}
        className="pointer-events-auto overflow-hidden rounded-xl border border-line bg-ink-850/95 shadow-panel backdrop-blur-xl"
      >
        <div className="flex items-center justify-between border-b border-line-soft px-3.5 py-2.5">
          <div className="flex items-center gap-2">
            <span className="relative flex h-1.5 w-1.5">
              <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-accent opacity-70" />
              <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-accent" />
            </span>
            <span className="text-[11px] font-semibold tracking-wide text-zinc-200">Rendering</span>
            <span className="font-mono text-[10px] text-zinc-500">
              {image.provider ?? "demo"} · {image.resultWidth ? "" : `${image.width}px source`}
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="tabular font-mono text-[11px] font-semibold text-accent">{Math.round(progress)}%</span>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label="Cancel job"
              className="text-zinc-500 hover:text-danger"
              onClick={() => void cancelUpscale(image.id)}
            >
              <X className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>

        <div className="h-[3px] w-full overflow-hidden bg-white/[0.06]">
          <div
            className="h-full bg-gradient-to-r from-accent-deep via-accent to-accent-soft transition-[width] duration-300 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>

        <ul className="grid grid-cols-2 gap-x-3 gap-y-2 px-3.5 py-3">
          {steps.map((step, index) => {
            const done = index < currentIndex || image.status === "done";
            const active = index === currentIndex;
            return (
              <li key={step.id} className="flex items-center gap-2">
                <span
                  className={cn(
                    "grid h-4 w-4 place-items-center rounded-full border text-[8px]",
                    done
                      ? "border-accent/40 bg-accent/15 text-accent"
                      : active
                        ? "border-accent/60 bg-accent/10 text-accent"
                        : "border-line text-zinc-600",
                  )}
                >
                  {done ? (
                    <Check className="h-2.5 w-2.5" />
                  ) : active ? (
                    <LoaderCircle className="h-2.5 w-2.5 animate-spin" />
                  ) : (
                    <span className="h-1 w-1 rounded-full bg-current" />
                  )}
                </span>
                <span
                  className={cn(
                    "truncate text-[10px]",
                    done ? "text-zinc-400" : active ? "font-medium text-zinc-100" : "text-zinc-600",
                  )}
                >
                  {step.label}
                </span>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
