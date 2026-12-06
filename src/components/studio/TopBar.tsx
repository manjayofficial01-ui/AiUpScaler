"use client";

import { ArrowRight, ChevronDown, Images, SlidersHorizontal } from "lucide-react";
import { useMemo } from "react";
import { APP_BUILD_DATE, APP_NAME_SHORT, APP_TAGLINE, appVersionLabel } from "@/lib/app-info";
import { cropDimensions, planForImage } from "@/lib/resolution";
import { useActiveImage, useStudio } from "@/lib/store";
import { cn, formatBytes } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/control";
import { ExportMenu } from "./ExportMenu";

export function TopBar() {
  const image = useActiveImage();
  const images = useStudio((state) => state.images);
  const config = useStudio((state) => state.apiConfig);
  const configError = useStudio((state) => state.configError);

  const plan = useMemo(
    () =>
      image
        ? planForImage({ width: image.width, height: image.height, crop: image.crop, settings: image.settings })
        : null,
    [image],
  );

  const provider = config?.providers.find((entry) => entry.id === config.defaultProvider);
  const totalBytes = images.reduce((sum, item) => sum + item.size, 0);
  const sourceDims = image ? cropDimensions(image.width, image.height, image.crop) : null;

  return (
    <header className="relative z-40 flex h-14 shrink-0 items-center gap-3 border-b border-line bg-ink-900/85 px-3 backdrop-blur-xl">
      <div className="flex shrink-0 items-center gap-2.5">
        <div className="grid h-8 w-8 place-items-center rounded-[10px] bg-gradient-to-br from-accent-soft via-accent to-accent-deep shadow-glow">
          <svg viewBox="0 0 24 24" className="h-4 w-4 text-ink-950" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 2.5 3.5 9v6L12 21.5 20.5 15V9L12 2.5Z" opacity="0.35" />
            <path d="M12 2.5v19M3.5 9l8.5 5 8.5-5" />
          </svg>
        </div>
        <div className="leading-none">
          <div className="flex items-center gap-1.5">
            <span className="text-[12px] font-semibold tracking-[0.14em] text-zinc-100">{APP_NAME_SHORT}</span>
            <span className="rounded-[3px] bg-accent px-1 py-[1px] text-[8px] font-bold tracking-wider text-ink-950 max-[379px]:hidden">
              4K
            </span>
            <span
              className="rounded-[3px] border border-line bg-ink-850 px-1 py-[1px] font-mono text-[8px] font-medium tracking-wide text-zinc-500"
              title={`Build ${APP_BUILD_DATE}`}
            >
              {appVersionLabel()}
            </span>
          </div>
          <span className="mt-1 block text-[8px] uppercase tracking-[0.2em] text-zinc-600">{APP_TAGLINE}</span>
        </div>
      </div>

      <div className="mx-1 hidden h-7 w-px bg-line sm:block" />

      <div className="flex min-w-0 flex-col max-[379px]:hidden">
        <span className="truncate text-[12px] font-medium text-zinc-200">
          {image?.name ?? "Untitled batch"}
        </span>
        <span className="flex items-center gap-1.5 text-[9px] uppercase tracking-[0.12em] text-zinc-600">
          <Images className="h-2.5 w-2.5" />
          {images.length} frame{images.length === 1 ? "" : "s"}
          {totalBytes > 0 ? ` · ${formatBytes(totalBytes)}` : ""}
          {image?.status === "processing" ? " · rendering" : ""}
        </span>
      </div>

      {image && plan && sourceDims ? (
        <div className="ml-2 hidden items-center gap-2 rounded-lg border border-line bg-ink-850/80 px-2.5 py-1.5 font-mono text-[10px] lg:flex">
          <span className="text-zinc-500">
            {sourceDims.width} × {sourceDims.height}
            {image.crop ? <span className="ml-1 text-accent/70">crop</span> : null}
          </span>
          <ArrowRight className="h-3 w-3 text-zinc-600" />
          <span className="font-semibold text-accent">
            {plan.width} × {plan.height}
          </span>
          <span className="rounded bg-accent/12 px-1.5 py-0.5 text-[8px] font-bold tracking-wider text-accent">
            {plan.label}
          </span>
        </div>
      ) : null}

      <div className="ml-auto flex items-center gap-2">
        <Button
          variant="ghost"
          size="icon"
          aria-label="Open inspector"
          className="lg:hidden"
          onClick={() => useStudio.getState().setView({ inspectorOpen: true })}
        >
          <SlidersHorizontal className="h-4 w-4" />
        </Button>

        <div
          className={cn(
            "hidden items-center gap-1.5 rounded-lg border px-2 py-1.5 text-[10px] md:flex",
            configError ? "border-danger/30 bg-danger/10 text-danger" : "border-line bg-ink-850/60 text-zinc-400",
          )}
          title={provider?.detail ?? "Provider configuration"}
        >
          <span
            className={cn(
              "h-1.5 w-1.5 rounded-full",
              configError ? "bg-danger" : provider?.mode === "remote" ? "bg-info" : "bg-accent",
            )}
          />
          <span className="font-medium">{configError ? "API offline" : (provider?.label ?? "Demo engine")}</span>
          {!configError && provider?.mode === "remote" ? <Chip tone="info">remote</Chip> : null}
        </div>

        <button
          type="button"
          className="hidden items-center gap-1 rounded-lg border border-line bg-ink-850/60 px-2 py-1.5 text-[10px] text-zinc-500 transition-colors hover:text-zinc-200 sm:flex"
          onClick={() => useStudio.getState().setView({ filmstripOpen: !useStudio.getState().filmstripOpen })}
        >
          Queue
          <ChevronDown className="h-3 w-3" />
        </button>

        <ExportMenu />
      </div>
    </header>
  );
}
