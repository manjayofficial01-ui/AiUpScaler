"use client";

import { FolderOpen, ImagePlus, LoaderCircle, Sparkles } from "lucide-react";
import { useRef, useState } from "react";
import { useStudio } from "@/lib/store";
import { toast } from "@/lib/toast";
import { Button } from "@/components/ui/button";

const SAMPLES = [
  { src: "/samples/portrait.jpg", name: "portrait-session.jpg", label: "Portrait" },
  { src: "/samples/architecture.jpg", name: "architecture-detail.jpg", label: "Architecture" },
];

export function DropZone() {
  const addFiles = useStudio((state) => state.addFiles);
  const inputRef = useRef<HTMLInputElement>(null);
  const [loadingSample, setLoadingSample] = useState<string | null>(null);

  const loadSample = async (sample: (typeof SAMPLES)[number]) => {
    setLoadingSample(sample.label);
    try {
      const response = await fetch(sample.src);
      if (!response.ok) throw new Error("missing");
      const blob = await response.blob();
      const file = new File([blob], sample.name, { type: blob.type || "image/jpeg" });
      await addFiles([file]);
    } catch {
      toast({
        variant: "error",
        title: "Sample unavailable",
        description: "Drop your own image instead — any format your browser can decode.",
      });
    } finally {
      setLoadingSample(null);
    }
  };

  return (
    <div className="absolute inset-0 flex items-center justify-center p-6">
      <div className="w-full max-w-[560px] animate-fade-in rounded-2xl border border-dashed border-line-strong bg-ink-900/55 p-8 text-center backdrop-blur-sm">
        <div className="mx-auto mb-5 flex h-14 w-14 items-center justify-center rounded-2xl border border-line bg-ink-850 shadow-float">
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

        <div className="mt-7 border-t border-line-soft pt-5">
          <p className="mb-3 text-[9px] uppercase tracking-[0.18em] text-zinc-600">Or try a sample frame</p>
          <div className="flex items-center justify-center gap-3">
            {SAMPLES.map((sample) => (
              <button
                key={sample.src}
                type="button"
                onClick={() => void loadSample(sample)}
                className="group relative h-[66px] w-[104px] overflow-hidden rounded-lg border border-line bg-ink-850 transition-all hover:border-accent/50"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={sample.src}
                  alt=""
                  className="h-full w-full object-cover opacity-85 transition-opacity group-hover:opacity-100"
                />
                <span className="absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-ink-950/95 to-transparent px-1.5 pb-1 pt-3 text-[9px] font-medium text-zinc-200">
                  {sample.label}
                  {loadingSample === sample.label ? <LoaderCircle className="h-2.5 w-2.5 animate-spin text-accent" /> : null}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-center gap-1.5 font-mono text-[9px] uppercase tracking-wider text-zinc-600">
          {["PNG", "JPG", "WebP", "AVIF", "GIF", "SVG", "HEIC", "TIFF"].map((format) => (
            <span key={format} className="rounded border border-line bg-white/[0.03] px-1.5 py-0.5">
              {format}
            </span>
          ))}
          <span className="ml-1">no file cap · no batch limit</span>
        </div>
      </div>
    </div>
  );
}
