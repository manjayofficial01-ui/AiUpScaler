"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { Slider } from "./slider";
import { Switch } from "./switch";

export function SliderRow({
  label,
  value,
  onChange,
  min = 0,
  max = 100,
  step = 1,
  unit = "",
  disabled,
  hint,
  accent,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  disabled?: boolean;
  hint?: string;
  accent?: "creative";
}) {
  return (
    <div className={cn("space-y-2", disabled && "opacity-45")}>
      <div className="flex items-baseline justify-between gap-2">
        <label className="text-[13px] font-medium text-zinc-300">{label}</label>
        <span
          className={cn(
            "tabular min-h-11 rounded px-2 py-1 font-mono text-[12px] tabular-nums",
            accent === "creative" ? "bg-creative-dim text-creative" : "bg-white/[0.05] text-zinc-300",
          )}
        >
          {Math.round(value)}
          {unit}
        </span>
      </div>
      <Slider
        value={[value]}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        onValueChange={(next) => onChange(next[0] ?? 0)}
        aria-label={label}
      />
      {hint ? <p className="text-[12px] leading-snug text-zinc-500">{hint}</p> : null}
    </div>
  );
}

export function SwitchRow({
  label,
  description,
  checked,
  onChange,
  disabled,
  icon,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  disabled?: boolean;
  icon?: ReactNode;
}) {
  return (
    <div className={cn("flex items-start justify-between gap-3", disabled && "opacity-45")}>
      <div className="min-w-0">
        <div className="flex items-center gap-2 text-[13px] font-medium text-zinc-200">
          {icon}
          {label}
        </div>
        {description ? <p className="mt-1 text-[12px] leading-snug text-zinc-500">{description}</p> : null}
      </div>
      <Switch checked={checked} onCheckedChange={onChange} disabled={disabled} aria-label={label} />
    </div>
  );
}

export function NumberInput({
  label,
  value,
  onChange,
  min = 16,
  max = 8192,
  disabled,
  suffix = "px",
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  disabled?: boolean;
  suffix?: string;
}) {
  return (
    <label className="block">
      <span className="mb-1 block text-[12px] uppercase tracking-[0.14em] text-zinc-500">{label}</span>
      <div className="flex items-center gap-1 rounded-lg border border-line bg-ink-950/60 px-2 focus-within:border-accent/50">
        <input
          type="number"
          value={Number.isFinite(value) ? value : ""}
          min={min}
          max={max}
          disabled={disabled}
          onChange={(event) => {
            const next = Number(event.target.value);
            if (Number.isFinite(next)) onChange(next);
          }}
          className="tabular h-9 w-full bg-transparent font-mono text-[14px] text-zinc-100 outline-none disabled:opacity-50"
        />
        <span className="shrink-0 text-[12px] text-zinc-600">{suffix}</span>
      </div>
    </label>
  );
}

export function Chip({
  children,
  tone = "neutral",
  className,
}: {
  children: ReactNode;
  tone?: "neutral" | "accent" | "creative" | "success" | "danger" | "info";
  className?: string;
}) {
  const tones: Record<string, string> = {
    neutral: "border-line bg-white/[0.04] text-zinc-400",
    accent: "border-accent/25 bg-accent/10 text-accent",
    creative: "border-creative/30 bg-creative/10 text-creative",
    success: "border-success/25 bg-success/10 text-success",
    danger: "border-danger/25 bg-danger/10 text-danger",
    info: "border-info/25 bg-info/10 text-info",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded border px-2 py-1 text-[11px] font-semibold uppercase tracking-[0.12em]",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
