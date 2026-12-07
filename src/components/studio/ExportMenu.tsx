"use client";

import { Archive, ChevronDown, Download, LoaderCircle } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { exportBatch, exportSingle, formatSupportsDpi } from "@/lib/export";
import { useActiveImage, useStudio } from "@/lib/store";
import { toast } from "@/lib/toast";
import type { ExportFormat } from "@/lib/types";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { SliderRow, SwitchRow } from "@/components/ui/control";
import { Segmented } from "@/components/ui/segmented";

const FORMATS: { value: ExportFormat; label: string }[] = [
  { value: "png", label: "PNG" },
  { value: "webp", label: "WebP" },
  { value: "jpg", label: "JPG" },
];

export function ExportMenu() {
  const open = useStudio((state) => state.exportOpen);
  const prefs = useStudio((state) => state.exportPrefs);
  const setPrefs = useStudio((state) => state.setExportPrefs);
  const setView = useStudio((state) => state.setView);
  const images = useStudio((state) => state.images);
  const active = useActiveImage();
  const rootRef = useRef<HTMLDivElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [busy, setBusy] = useState<"single" | "batch" | null>(null);
  const [batchProgress, setBatchProgress] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; right: number } | null>(null);

  const doneCount = images.filter((item) => item.resultBlob).length;
  const dpiSupported = formatSupportsDpi(prefs.format);

  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (!open) return;
    const update = () => {
      const rect = rootRef.current?.getBoundingClientRect();
      if (!rect) return;
      setMenuPos({ top: rect.bottom + 8, right: Math.max(12, window.innerWidth - rect.right) });
    };
    update();
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!rootRef.current?.contains(target) && !menuRef.current?.contains(target)) {
        setView({ exportOpen: false });
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setView({ exportOpen: false });
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open, setView]);

  const handleSingle = async () => {
    if (!active) {
      toast({ variant: "error", title: "No image selected", description: "Upload or select a frame first." });
      return;
    }
    if (!active.resultBlob) {
      toast({ variant: "error", title: "Nothing to export", description: "Upscale this frame first." });
      return;
    }
    setBusy("single");
    try {
      const result = await exportSingle(active, prefs);
      if (prefs.dpi && !result.dpiApplied) {
        toast({
          title: "DPI not embedded",
          description: "WebP has no DPI field — use PNG or JPG for 300 DPI print metadata.",
        });
      }
      toast({
        variant: "success",
        title: "Export ready",
        description: `${prefs.format.toUpperCase()} · ${(result.bytes / (1024 * 1024)).toFixed(1)}MB${
          result.dpiApplied ? " · 300 DPI" : ""
        }`,
      });
    } catch (error) {
      toast({
        variant: "error",
        title: "Export failed",
        description: error instanceof Error ? error.message : "Could not encode the image.",
      });
    } finally {
      setBusy(null);
    }
  };

  const handleBatch = async () => {
    if (!doneCount) {
      toast({ variant: "error", title: "Nothing to export", description: "Upscale at least one frame first." });
      return;
    }
    setBusy("batch");
    try {
      const result = await exportBatch(images, prefs, (percent, label) => {
        setBatchProgress(`${percent}% · ${label}`);
      });
      toast({
        variant: "success",
        title: `ZIP with ${result.count} images`,
        description: `${(result.bytes / (1024 * 1024)).toFixed(1)}MB archive downloaded.`,
      });
    } catch (error) {
      toast({
        variant: "error",
        title: "Batch export failed",
        description: error instanceof Error ? error.message : "Could not build the archive.",
      });
    } finally {
      setBusy(null);
      setBatchProgress(null);
    }
  };

  return (
    <div ref={rootRef} className="relative">
      <Button
        variant="primary"
        size="md"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setView({ exportOpen: !open })}
        className="gap-2 pr-2.5"
      >
        <Download className="h-4 w-4" />
        {/* Icon-only below sm so the primary action survives the 320px reflow width */}
        <span className="hidden sm:inline">Export</span>
        <ChevronDown className={cn("h-3 w-3 transition-transform", open && "rotate-180")} />
        <kbd className="ml-0.5 hidden rounded border border-ink-950/25 px-1 font-mono text-[12px] text-ink-950/60 xl:inline">
          ⌘E
        </kbd>
      </Button>

      {open && mounted && menuPos
        ? createPortal(
            <div
              ref={menuRef}
              role="menu"
              style={{ top: menuPos.top, right: menuPos.right }}
              className="fixed z-[70] w-[320px] max-w-[calc(100vw-24px)] animate-scale-in rounded-xl border border-line bg-ink-850/97 p-3 shadow-panel backdrop-blur-xl"
            >
          <div className="mb-3 flex items-center justify-between">
            <span className="text-[11px] font-semibold uppercase tracking-[0.18em] text-zinc-500">Export</span>
            <span className="font-mono text-[11px] text-zinc-500">
              {active?.resultWidth ? `${active.resultWidth} × ${active.resultHeight}` : "no render yet"}
            </span>
          </div>

          <Segmented
            ariaLabel="Export format"
            value={prefs.format}
            onChange={(format) => setPrefs({ format })}
            options={FORMATS}
            className="w-full"
          />

          <div className="mt-3">
            <SliderRow
              label="Quality"
              value={prefs.quality}
              onChange={(quality) => setPrefs({ quality })}
              min={40}
              max={100}
              unit="%"
              disabled={prefs.format === "png"}
              hint={prefs.format === "png" ? "PNG is lossless — quality does not apply." : undefined}
            />
          </div>

          <div className="mt-3 rounded-lg bg-ink-950/40 p-3">
            <SwitchRow
              label="300 DPI metadata"
              description="Print-ready density tagged in the file header."
              checked={prefs.dpi && dpiSupported}
              disabled={!dpiSupported}
              onChange={(dpi) => setPrefs({ dpi })}
            />
            {!dpiSupported ? (
              <p className="mt-2 text-[12px] leading-snug text-zinc-500">
                WebP has no DPI field. Choose PNG or JPG to embed 300 DPI.
              </p>
            ) : null}
          </div>

          <div className="mt-3 space-y-2">
            <Button variant="secondary" size="md" className="w-full" onClick={handleSingle} disabled={busy !== null}>
              {busy === "single" ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
              Export current frame
            </Button>
            <Button variant="ghost" size="md" className="w-full justify-between" onClick={handleBatch} disabled={busy !== null}>
              <span className="flex items-center gap-2">
                <Archive className="h-4 w-4" />
                Download batch as ZIP
              </span>
              <span className="font-mono text-[12px] text-zinc-500">{doneCount || ""}</span>
            </Button>
            {batchProgress ? (
              <p className="truncate px-1 font-mono text-[12px] text-accent">{batchProgress}</p>
            ) : null}
          </div>

          <p className="mt-3 border-t border-line-soft pt-2 text-[12px] leading-relaxed text-zinc-500">
            {prefs.format === "jpg"
              ? "JPG flattens transparency onto white and writes JFIF density."
              : prefs.format === "png"
                ? "PNG keeps alpha and writes a pHYs chunk for 300 DPI."
                : "WebP keeps alpha at a smaller size; DPI tagging is skipped."}
          </p>
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
