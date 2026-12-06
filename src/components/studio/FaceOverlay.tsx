"use client";

import type { FaceBox } from "@/lib/types";

export function FaceOverlay({ faces }: { faces: FaceBox[] }) {
  return (
    <div className="pointer-events-none absolute inset-0">
      {faces.map((face, index) => (
        <div
          key={`${face.x}-${face.y}-${index}`}
          className="absolute rounded-[4px] border border-info/70 bg-info/[0.06] shadow-[0_0_24px_rgba(103,232,249,0.15)]"
          style={{
            left: `${face.x * 100}%`,
            top: `${face.y * 100}%`,
            width: `${face.w * 100}%`,
            height: `${face.h * 100}%`,
          }}
        >
          <span className="absolute -top-[18px] left-0 whitespace-nowrap rounded-sm bg-info/20 px-1.5 py-[1px] font-mono text-[9px] font-semibold tracking-wide text-info">
            face {index + 1}
          </span>
          <span className="absolute -left-px -top-px h-2 w-2 border-l border-t border-info" />
          <span className="absolute -right-px -top-px h-2 w-2 border-r border-t border-info" />
          <span className="absolute -bottom-px -left-px h-2 w-2 border-b border-l border-info" />
          <span className="absolute -bottom-px -right-px h-2 w-2 border-b border-r border-info" />
        </div>
      ))}
      {faces.length === 0 ? (
        <div className="absolute left-1/2 top-3 -translate-x-1/2 rounded-full border border-line bg-ink-950/85 px-2.5 py-1 text-[10px] text-zinc-400">
          No face regions detected
        </div>
      ) : null}
    </div>
  );
}
