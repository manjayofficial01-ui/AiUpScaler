"use client";

import { Camera, History, Package, Palette, UserRound, type LucideIcon } from "lucide-react";
import { PRESETS } from "@/lib/presets";
import type { PresetId } from "@/lib/types";
import { cn } from "@/lib/utils";

const ICONS: Record<PresetId, LucideIcon> = {
  photography: Camera,
  portrait: UserRound,
  product: Package,
  "digital-art": Palette,
  restoration: History,
};

export function PresetGrid({
  active,
  onSelect,
}: {
  active: PresetId;
  onSelect: (preset: PresetId) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-1.5">
      {PRESETS.map((preset) => {
        const Icon = ICONS[preset.id];
        const selected = active === preset.id;
        return (
          <button
            key={preset.id}
            type="button"
            onClick={() => onSelect(preset.id)}
            className={cn(
              "group relative overflow-hidden rounded-lg border px-2.5 py-2 text-left transition-all",
              selected
                ? "border-accent/45 bg-accent/[0.07] shadow-[inset_0_0_0_1px_rgba(198,247,90,0.12)]"
                : "border-line bg-ink-850/60 hover:border-line-strong hover:bg-ink-800",
              preset.id === "restoration" && "col-span-2",
            )}
          >
            <div className="flex items-center gap-1.5">
              <Icon className={cn("h-3.5 w-3.5", selected ? "text-accent" : "text-zinc-500")} />
              <span className={cn("text-[11px] font-medium", selected ? "text-zinc-100" : "text-zinc-300")}>
                {preset.name}
              </span>
            </div>
            <p className="mt-0.5 text-[9px] leading-tight text-zinc-500">{preset.hint}</p>
            {preset.engine === "creative" ? (
              <span className="absolute right-1.5 top-1.5 h-1 w-1 rounded-full bg-creative" />
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
