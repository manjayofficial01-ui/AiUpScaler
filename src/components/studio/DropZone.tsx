"use client";

import { FolderOpen, ImagePlus, Sparkles } from "lucide-react";
import { useRef } from "react";
import { useStudio } from "@/lib/store";
import { Button } from "@/components/ui/button";

export function DropZone() {
  const addFiles = useStudio((state) => state.addFiles);
  const inputRef = useRef<HTMLInputElement>(null);

  return (
    <div className="absolute inset-0 flex items-center justify-center p-6">
      <div className="w-full max-w-[560px] animate-fade-in rounded-2xl border border-dashed border-line-strong bg-ink-900/55 p-8 text-center backdrop-blur-sm">
        <div className="mx-auto mb-6 flex h-14 w-14 items-center justify-center rounded-2xl border border-line bg-ink-850 shadow-float">
          <ImagePlus className="h-6 w-6 text-accent" />
        </div>

        <h1 className="text-balance text-xl font-semibold tracking-tight text-zinc-100">
          Drop images into the studio
        </h1>
        <p className="mx-auto mt-2 max-w-[400px] text-balance text-[12px] leading-relaxed text-zinc-500">
          Restore structure with the faithful engine, or synthesize micro-detail with the creative engine —
          then export exact 4K frames with 300 DPI metadata.
        </p>

        <div className="mt-6 flex items-center justify-center gap-2">
          <Button variant="primary" size="lg" onClick={() => inputRef.current?.click()}>
            <FolderOpen className="h-4 w-4" />
            Browse files
          </Button>
          <Button variant="secondary" size="lg" onClick={() => inputRef.current?.click()}>
            <Sparkles className="h-4 w-4 text-accent" />
            Add to batch
          </Button>
        </div>

        <input
          ref={inputRef}
          type="file"
          multiple
          accept="image/*"
          className="hidden"
          onChange={(event) => {
            const files = Array.from(event.target.files ?? []);
            if (files.length) void addFiles(files);
            event.target.value = "";
          }}
        />

        <div className="mt-6 flex flex-wrap items-center justify-center gap-2 font-mono text-[12px] uppercase tracking-wider text-zinc-600">
          {["PNG", "JPG", "WebP", "AVIF", "GIF", "SVG", "HEIC", "TIFF"].map((format) => (
            <span key={format} className="rounded border border-line bg-white/[0.03] px-2 py-1">
              {format}
            </span>
          ))}
          <span className="ml-1">no file cap · no batch limit</span>
        </div>
      </div>
    </div>
  );
}
