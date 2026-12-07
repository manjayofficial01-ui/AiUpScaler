"use client";

import { Columns2, Crop, Hand, Keyboard, KeyboardOff, Maximize, RotateCcw, ScanFace, Square, type LucideIcon } from "lucide-react";
import { useActiveImage, useStudio } from "@/lib/store";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Hint } from "@/components/ui/tooltip";
import type { ViewMode } from "@/lib/types";

const VIEW_MODES: { id: ViewMode; label: string; icon: LucideIcon }[] = [
  { id: "split", label: "Split curtain", icon: Columns2 },
  { id: "side", label: "Side by side", icon: Square },
  { id: "single", label: "Single view", icon: Maximize },
];

const ZOOMS = [
  { label: "100", value: 1 },
  { label: "200", value: 2 },
  { label: "400", value: 4 },
];

export function ToolRail() {
  const image = useActiveImage();
  const viewMode = useStudio((state) => state.viewMode);
  const fit = useStudio((state) => state.fit);
  const zoom = useStudio((state) => state.zoom);
  const panTool = useStudio((state) => state.panTool);
  const showFaces = useStudio((state) => state.showFaces);
  const cropTool = useStudio((state) => state.cropTool);
  const shortcutsEnabled = useStudio((state) => state.shortcutsEnabled);
  const setView = useStudio((state) => state.setView);
  const zoomTo = useStudio((state) => state.zoomTo);
  const disabled = !image;

  return (
    <div className="pointer-events-none absolute left-3 top-1/2 z-30 -translate-y-1/2">
      <div className="pointer-events-auto flex w-14 flex-col items-center gap-1 rounded-xl border border-line bg-ink-850/92 p-1 shadow-float backdrop-blur-xl">
        {VIEW_MODES.map((mode) => {
          const Icon = mode.icon;
          return (
            <Hint key={mode.id} label={mode.label}>
              <Button
                size="icon-sm"
                variant="ghost"
                aria-label={mode.label}
                aria-pressed={viewMode === mode.id}
                disabled={disabled}
                onClick={() => setView({ viewMode: mode.id })}
                className={cn("h-8 w-8", viewMode === mode.id && "bg-white/[0.08] text-accent")}
              >
                <Icon className="h-[15px] w-[15px]" />
              </Button>
            </Hint>
          );
        })}

        <div className="my-1 h-px w-6 bg-line" />

        <Hint label="Fit to screen" shortcut="0">
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Fit to screen"
            disabled={disabled}
            onClick={() => zoomTo(null)}
            className={cn("h-8 w-8", fit && "bg-white/[0.08] text-accent")}
          >
            <Maximize className="h-[15px] w-[15px]" />
          </Button>
        </Hint>
        {ZOOMS.map((entry) => (
          <Hint key={entry.value} label={`${entry.label}% zoom`} shortcut={entry.value === 1 ? "1" : undefined}>
            <button
              type="button"
              disabled={disabled}
              onClick={() => zoomTo(entry.value)}
              className={cn(
                "min-h-11 min-w-11 rounded-lg font-mono text-[12px] transition-colors disabled:opacity-40",
                !fit && Math.abs(zoom - entry.value) < 0.01
                  ? "bg-white/[0.08] text-accent"
                  : "text-zinc-500 hover:bg-white/[0.06] hover:text-zinc-200",
              )}
            >
              {entry.label}
            </button>
          </Hint>
        ))}

        <div className="my-1 h-px w-6 bg-line" />

        <Hint label="Pan tool" shortcut="H">
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Pan tool"
            aria-pressed={panTool}
            disabled={disabled}
            onClick={() => setView({ panTool: !panTool })}
            className={cn("h-8 w-8", panTool && "bg-white/[0.08] text-accent")}
          >
            <Hand className="h-[15px] w-[15px]" />
          </Button>
        </Hint>
        <Hint label="Face map overlay" shortcut="F">
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Face map overlay"
            aria-pressed={showFaces}
            disabled={disabled}
            onClick={() => setView({ showFaces: !showFaces })}
            className={cn("h-8 w-8", showFaces && "bg-info/15 text-info")}
          >
            <ScanFace className="h-[15px] w-[15px]" />
          </Button>
        </Hint>
        <Hint label="Crop / aspect pre-trim" shortcut="C">
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Crop and aspect pre-trim"
            aria-pressed={cropTool}
            disabled={disabled}
            onClick={() => setView({ cropTool: !cropTool, panTool: false })}
            className={cn("h-8 w-8", cropTool && "bg-accent/15 text-accent")}
          >
            <Crop className="h-[15px] w-[15px]" />
          </Button>
        </Hint>
        <Hint label="Reset view" shortcut="R">
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Reset view"
            disabled={disabled}
            onClick={() =>
              setView({
                fit: true,
                zoom: 1,
                pan: { x: 0, y: 0 },
                split: 50,
                showOriginal: false,
                panTool: false,
                viewMode: "split",
              })
            }
            className="h-8 w-8 text-zinc-500"
          >
            <RotateCcw className="h-[14px] w-[14px]" />
          </Button>
        </Hint>
        <Hint label={shortcutsEnabled ? "Disable keyboard shortcuts" : "Enable keyboard shortcuts"}>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={shortcutsEnabled ? "Disable keyboard shortcuts" : "Enable keyboard shortcuts"}
            aria-pressed={shortcutsEnabled}
            onClick={() => setView({ shortcutsEnabled: !shortcutsEnabled })}
            className="h-8 w-8 text-zinc-500"
          >
            {shortcutsEnabled ? <Keyboard className="h-[14px] w-[14px]" /> : <KeyboardOff className="h-[14px] w-[14px]" />}
          </Button>
        </Hint>
      </div>
    </div>
  );
}
