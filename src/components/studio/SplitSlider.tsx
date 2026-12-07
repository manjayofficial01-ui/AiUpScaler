"use client";

import { ChevronsLeftRight } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { clamp, cn } from "@/lib/utils";

export function SplitSlider({
  split,
  onChange,
  containerRef,
  leftLabel,
  rightLabel,
  badge,
}: {
  split: number;
  onChange: (value: number) => void;
  containerRef: React.RefObject<HTMLDivElement | null>;
  leftLabel: string;
  rightLabel: string;
  badge?: string;
}) {
  const [dragging, setDragging] = useState(false);
  const active = useRef(false);
  const frame = useRef<number | null>(null);
  const pending = useRef<number | null>(null);

  const commit = useCallback(
    (clientX: number) => {
      const rect = containerRef.current?.getBoundingClientRect();
      if (!rect || rect.width === 0) return;
      const value = clamp(((clientX - rect.left) / rect.width) * 100, 1, 99);
      pending.current = value;
      if (frame.current !== null) return;
      frame.current = requestAnimationFrame(() => {
        frame.current = null;
        if (pending.current !== null) onChange(pending.current);
      });
    },
    [containerRef, onChange],
  );

  return (
    <div className="pointer-events-none absolute inset-0 z-20">
      <div className="absolute inset-y-0" style={{ left: `${split}%` }}>
        <div className="absolute inset-y-0 -left-px w-[2px] bg-white/80 shadow-[0_0_22px_rgba(0,0,0,0.75)]" />
        <div className="absolute inset-y-0 -left-[3px] w-2 bg-gradient-to-b from-transparent via-accent/50 to-transparent" />

        <div
          role="separator"
          tabIndex={0}
          aria-label="Before / after divider"
          aria-valuemin={1}
          aria-valuemax={99}
          aria-valuenow={Math.round(split)}
          aria-orientation="vertical"
          onKeyDown={(event) => {
            if (event.key === "ArrowLeft") onChange(clamp(split - 2, 1, 99));
            if (event.key === "ArrowRight") onChange(clamp(split + 2, 1, 99));
          }}
          onPointerDown={(event) => {
            event.preventDefault();
            event.stopPropagation();
            (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
            active.current = true;
            setDragging(true);
          }}
          onPointerMove={(event) => {
            if (!active.current) return;
            event.stopPropagation();
            commit(event.clientX);
          }}
          onPointerUp={(event) => {
            event.stopPropagation();
            active.current = false;
            setDragging(false);
          }}
          onPointerCancel={() => {
            active.current = false;
            setDragging(false);
          }}
          className="pointer-events-auto absolute left-1/2 top-1/2 -ml-[32px] -mt-[22px] flex h-14 w-16 cursor-ew-resize items-center justify-center outline-none"
        >
          <span
            className={cn(
              "grid h-[34px] w-[34px] place-items-center rounded-full border border-white/25 bg-ink-900/90 text-zinc-100 shadow-[0_6px_18px_rgba(0,0,0,0.65)] backdrop-blur transition-transform",
              dragging ? "scale-110 border-accent/70 text-accent" : "hover:scale-105 hover:border-accent/50",
            )}
          >
            <ChevronsLeftRight className="h-4 w-4" />
          </span>
        </div>
      </div>

      <div
        className="absolute top-3 flex items-center gap-2 rounded-full border border-white/10 bg-ink-950/75 px-3 py-1 text-[12px] font-medium tracking-wide text-zinc-300 backdrop-blur"
        style={{ left: `clamp(8px, calc(${split}% - 108px), calc(100% - 200px))` }}
      >
        <span className="h-1.5 w-1.5 rounded-full bg-zinc-500" />
        {leftLabel}
      </div>
      <div
        className="absolute top-3 flex items-center gap-2 rounded-full border border-accent/30 bg-accent/12 px-3 py-1 text-[12px] font-semibold tracking-wide text-accent backdrop-blur"
        style={{ left: `clamp(112px, calc(${split}% + 14px), calc(100% - 128px))` }}
      >
        <span className="h-1.5 w-1.5 rounded-full bg-accent" />
        {rightLabel}
        {badge ? <span className="hidden rounded bg-accent/20 px-1 font-mono text-[11px] sm:inline">{badge}</span> : null}
      </div>
    </div>
  );
}
