"use client";

import { TriangleAlert, Archive, CircleCheck, ChevronDown, Clock, LoaderCircle, Plus, Play, Trash2, X } from "lucide-react";
import { useRef, useState } from "react";
import { processAll } from "@/lib/client-job";
import { exportBatch } from "@/lib/export";
import { useStudio } from "@/lib/store";
import { toast } from "@/lib/toast";
import type { ImageItem, JobStatus } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

const STATUS_STYLES: Record<JobStatus, { label: string; dot: string; chip: string }> = {
  queued: { label: "Queued", dot: "bg-zinc-500", chip: "text-zinc-400 border-line" },
  processing: { label: "Processing", dot: "bg-accent animate-pulse", chip: "text-accent border-accent/30" },
  done: { label: "Done", dot: "bg-success", chip: "text-success border-success/30" },
  error: { label: "Error", dot: "bg-danger", chip: "text-danger border-danger/30" },
  canceled: { label: "Canceled", dot: "bg-zinc-600", chip: "text-zinc-500 border-line" },
};

function Thumb({ item, active }: { item: ImageItem; active: boolean }) {
  const setActive = useStudio((state) => state.setActive);
  const removeImage = useStudio((state) => state.removeImage);
  const status = STATUS_STYLES[item.status];

  return (
    <div
      role="button"
      tabIndex={0}
      onClick={() => setActive(item.id)}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          setActive(item.id);
        }
      }}
      className={cn(
        "group relative h-[78px] w-[104px] shrink-0 cursor-pointer overflow-hidden rounded-lg border bg-ink-850 text-left transition-all",
        active ? "border-accent ring-1 ring-accent/40" : "border-line hover:border-line-strong",
      )}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={item.resultUrl ?? item.originalUrl}
        alt=""
        draggable={false}
        className="h-full w-full object-cover opacity-90 transition-opacity group-hover:opacity-100"
      />

      <div className="absolute inset-x-0 top-0 flex items-center justify-between p-1">
        <span className="flex items-center gap-1 rounded bg-ink-950/80 px-1 py-1 text-[12px] font-semibold uppercase tracking-wider text-zinc-300 backdrop-blur">
          <span className={cn("h-1.5 w-1.5 rounded-full", status.dot)} />
          {status.label}
        </span>
        <button
          type="button"
          aria-label={`Remove ${item.name}`}
          onClick={(event) => {
            event.stopPropagation();
            removeImage(item.id);
          }}
          className="min-h-11 min-w-11 rounded bg-ink-950/80 p-2 text-zinc-300 opacity-0 backdrop-blur transition-opacity hover:text-danger focus-visible:opacity-100 group-hover:opacity-100"
        >
          <X className="h-3 w-3" />
        </button>
      </div>

      <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-ink-950/95 via-ink-950/70 to-transparent px-2 pb-1 pt-4">
        <p className="truncate text-[12px] font-medium text-zinc-200">{item.name}</p>
        <p className="font-mono text-[12px] text-zinc-500">
          {item.resultWidth ? `${item.resultWidth}×${item.resultHeight}` : `${item.width}×${item.height}`}
        </p>
      </div>

      {item.status === "processing" ? (
        <div className="absolute inset-x-0 bottom-0 h-[2px] bg-white/10">
          <div className="h-full bg-accent transition-[width] duration-200" style={{ width: `${item.progress}%` }} />
        </div>
      ) : null}
    </div>
  );
}

export function Filmstrip() {
  const images = useStudio((state) => state.images);
  const open = useStudio((state) => state.filmstripOpen);
  const activeId = useStudio((state) => state.activeId);
  const setView = useStudio((state) => state.setView);
  const addFiles = useStudio((state) => state.addFiles);
  const clearAll = useStudio((state) => state.clearAll);
  const prefs = useStudio((state) => state.exportPrefs);
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [zipLabel, setZipLabel] = useState<string | null>(null);

  const done = images.filter((item) => item.resultBlob).length;
  const failed = images.filter((item) => item.status === "error").length;
  const processing = images.filter((item) => item.status === "processing").length;

  const runBatch = async () => {
    setBusy(true);
    await processAll();
    setBusy(false);
  };

  const downloadZip = async () => {
    setBusy(true);
    try {
      const result = await exportBatch(images, prefs, (percent, label) => setZipLabel(`${percent}% · ${label}`));
      toast({
        variant: "success",
        title: `ZIP ready · ${result.count} frames`,
        description: `${(result.bytes / (1024 * 1024)).toFixed(1)}MB archive downloaded.`,
      });
    } catch (error) {
      toast({
        variant: "error",
        title: "ZIP export failed",
        description: error instanceof Error ? error.message : "Could not build the archive.",
      });
    } finally {
      setBusy(false);
      setZipLabel(null);
    }
  };

  return (
    <section className="shrink-0 border-t border-line bg-ink-900/92 backdrop-blur-xl">
      <div className="flex h-12 items-center gap-2 px-3">
        <button
          type="button"
          onClick={() => setView({ filmstripOpen: !open })}
          className="flex min-h-11 min-w-11 items-center gap-2 rounded-lg px-2 text-[12px] font-semibold uppercase tracking-[0.16em] text-zinc-400 transition-colors hover:bg-white/5 hover:text-zinc-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60"
          aria-expanded={open}
        >
          <ChevronDown className={cn("h-4 w-4 transition-transform duration-200", open && "rotate-180")} />
          <span className="sm:hidden">Queue</span>
          <span className="hidden sm:inline">Batch queue</span>
        </button>

        <div className="flex items-center gap-1 font-mono text-[12px]">
          <span className="rounded bg-white/[0.06] px-2 py-1 text-zinc-300">{images.length}</span>
          {processing ? (
            <span className="flex items-center gap-1 rounded bg-accent/10 px-2 py-1 text-accent">
              <LoaderCircle className="h-3 w-3 animate-spin" /> {processing}
            </span>
          ) : null}
          {done ? (
            <span className="flex items-center gap-1 rounded bg-success/10 px-2 py-1 text-success">
              <CircleCheck className="h-3 w-3" /> {done}
            </span>
          ) : null}
          {failed ? (
            <span className="flex items-center gap-1 rounded bg-danger/10 px-2 py-1 text-danger">
              <TriangleAlert className="h-3 w-3" /> {failed}
            </span>
          ) : null}
        </div>

        <div className="ml-auto flex items-center gap-2">
          {zipLabel ? <span className="font-mono text-[12px] text-accent">{zipLabel}</span> : null}
          <Button size="sm" variant="ghost" aria-label="Process all queued images" onClick={() => void runBatch()} disabled={!images.length || busy}>
            {busy ? <LoaderCircle className="h-3 w-3 animate-spin" /> : <Play className="h-3 w-3" />}
            <span className="hidden sm:inline">Process all</span>
          </Button>
          <Button size="sm" variant="secondary" aria-label="Download upscaled images as ZIP" onClick={() => void downloadZip()} disabled={!done || busy}>
            <Archive className="h-3 w-3" />
            <span className="hidden sm:inline">Download ZIP</span>
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Add images"
            onClick={() => inputRef.current?.click()}
            title="Add images to the batch"
          >
            <Plus className="h-4 w-4" />
          </Button>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label="Clear batch"
            onClick={clearAll}
            disabled={!images.length}
            title="Clear batch"
            className="text-zinc-500 hover:text-danger"
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>

        <input
          ref={inputRef}
          type="file"
          multiple
          accept="image/png,image/jpeg,image/webp,image/avif"
          className="hidden"
          onChange={(event) => {
            const files = Array.from(event.target.files ?? []);
            if (files.length) void addFiles(files);
            event.target.value = "";
          }}
        />
      </div>

      <div
        className={cn(
          "grid transition-[grid-template-rows,opacity] duration-300 ease-studio",
          open ? "grid-rows-[1fr] opacity-100" : "grid-rows-[0fr] opacity-0",
        )}
      >
        <div className="overflow-hidden">
          <div className="flex items-stretch gap-2 overflow-x-auto px-3 pb-3 no-scrollbar">
            {images.map((item) => (
              <Thumb key={item.id} item={item} active={item.id === activeId} />
            ))}

            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              className="flex h-[78px] w-[104px] shrink-0 flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-line-strong bg-ink-850/40 text-zinc-600 transition-colors hover:border-accent/40 hover:text-zinc-300"
            >
              <Plus className="h-4 w-4" />
              <span className="text-[12px]">Add frames</span>
            </button>

            {!images.length ? (
              <div className="flex items-center gap-2 px-2 text-[12px] text-zinc-600">
                <Clock className="h-3 w-3" />
                Uploaded frames appear here with live status badges.
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </section>
  );
}
