"use client";

import { LoaderCircle, ScanFace } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { detectFaceCandidates } from "@/lib/face-detect";
import { planForImage } from "@/lib/resolution";
import { useActiveImage, useStudio } from "@/lib/store";
import type { AspectId, CropRect } from "@/lib/types";
import { clamp, cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { DropZone } from "./DropZone";
import { FaceOverlay } from "./FaceOverlay";
import { ProcessingOverlay } from "./ProcessingOverlay";
import { SplitSlider } from "./SplitSlider";
import { ToolRail } from "./ToolRail";

const ASPECTS: { id: AspectId; label: string }[] = [
  { id: "1:1", label: "1:1" },
  { id: "4:5", label: "4:5" },
  { id: "3:2", label: "3:2" },
  { id: "16:9", label: "16:9" },
  { id: "9:16", label: "9:16" },
];

function ImagePane({
  src,
  width,
  height,
  offset,
  scale,
  clip,
  children,
  className,
}: {
  src: string;
  width: number;
  height: number;
  offset: { x: number; y: number };
  scale: number;
  clip?: string;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("absolute inset-0 overflow-hidden", className)} style={clip ? { clipPath: clip } : undefined}>
      <div
        className="absolute left-0 top-0 will-change-transform"
        style={{
          width,
          height,
          transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${scale})`,
          transformOrigin: "0 0",
        }}
      >
        <div className="checker absolute inset-0" />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={src}
          alt=""
          draggable={false}
          className="relative block h-full w-full select-none"
          style={{ imageRendering: scale > 2.2 ? "pixelated" : "auto" }}
        />
        {children}
      </div>
    </div>
  );
}

function CropOverlay({
  crop,
  width,
  height,
  scale,
  aspect,
  onChange,
}: {
  crop: CropRect;
  width: number;
  height: number;
  scale: number;
  aspect: AspectId;
  onChange: (crop: CropRect) => void;
}) {
  const moveRef = useRef<{ startX: number; startY: number; crop: CropRect } | null>(null);
  const [moving, setMoving] = useState(false);

  return (
    <div
      className="absolute"
      style={{
        left: crop.x * width,
        top: crop.y * height,
        width: crop.w * width,
        height: crop.h * height,
        boxShadow: "0 0 0 9999px rgba(4,4,7,0.6)",
      }}
    >
      <div className="pointer-events-none absolute inset-0 border border-accent/80">
        <span className="absolute -left-px -top-px h-3 w-3 border-l-2 border-t-2 border-accent" />
        <span className="absolute -right-px -top-px h-3 w-3 border-r-2 border-t-2 border-accent" />
        <span className="absolute -bottom-px -left-px h-3 w-3 border-b-2 border-l-2 border-accent" />
        <span className="absolute -bottom-px -right-px h-3 w-3 border-b-2 border-r-2 border-accent" />
        <span className="absolute left-1/2 top-0 h-full w-px -translate-x-1/2 bg-accent/20" />
        <span className="absolute left-0 top-1/2 h-px w-full -translate-y-1/2 bg-accent/20" />
      </div>

      <div
        className={cn("pointer-events-auto absolute inset-0 cursor-move", moving && "cursor-grabbing")}
        onPointerDown={(event) => {
          event.stopPropagation();
          (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
          moveRef.current = { startX: event.clientX, startY: event.clientY, crop };
          setMoving(true);
        }}
        onPointerMove={(event) => {
          if (!moveRef.current) return;
          event.stopPropagation();
          const dx = (event.clientX - moveRef.current.startX) / (scale * width);
          const dy = (event.clientY - moveRef.current.startY) / (scale * height);
          const base = moveRef.current.crop;
          onChange({
            ...base,
            x: clamp(base.x + dx, 0, 1 - base.w),
            y: clamp(base.y + dy, 0, 1 - base.h),
          });
        }}
        onPointerUp={() => {
          moveRef.current = null;
          setMoving(false);
        }}
        onPointerCancel={() => {
          moveRef.current = null;
          setMoving(false);
        }}
      />

      <span className="pointer-events-none absolute left-2 top-2 rounded bg-ink-950/85 px-2 py-1 font-mono text-[12px] uppercase tracking-wider text-accent">
        Crop {aspect}
      </span>
      <span className="pointer-events-none absolute bottom-2 right-2 rounded bg-ink-950/85 px-2 py-1 font-mono text-[12px] text-accent/80">
        {Math.round(crop.w * 100)}% · {Math.round(crop.h * 100)}%
      </span>
    </div>
  );
}

export function Viewport() {
  const image = useActiveImage();
  const viewMode = useStudio((state) => state.viewMode);
  const fit = useStudio((state) => state.fit);
  const zoom = useStudio((state) => state.zoom);
  const pan = useStudio((state) => state.pan);
  const split = useStudio((state) => state.split);
  const showOriginal = useStudio((state) => state.showOriginal);
  const showFaces = useStudio((state) => state.showFaces);
  const panTool = useStudio((state) => state.panTool);
  const cropTool = useStudio((state) => state.cropTool);
  const centerPending = useStudio((state) => state.centerPending);
  const setView = useStudio((state) => state.setView);
  const setCrop = useStudio((state) => state.setCrop);
  const setCropAspect = useStudio((state) => state.setCropAspect);
  const status = image?.status;

  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const dragRef = useRef<{ x: number; y: number; startX: number; startY: number } | null>(null);
  const [surfaceEl, setSurfaceEl] = useState<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [dragging, setDragging] = useState(false);

  // The canvas element only mounts once a frame exists, so observe via callback ref.
  const attachSurface = useCallback((node: HTMLDivElement | null) => {
    surfaceRef.current = node;
    setSurfaceEl(node);
  }, []);

  useEffect(() => {
    if (!surfaceEl) return;
    const observer = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (rect) setSize({ width: rect.width, height: rect.height });
    });
    observer.observe(surfaceEl);
    setSize({ width: surfaceEl.clientWidth, height: surfaceEl.clientHeight });
    return () => observer.disconnect();
  }, [surfaceEl]);

  const plan = useMemo(
    () =>
      image
        ? planForImage({
            width: image.width,
            height: image.height,
            crop: image.crop,
            settings: image.settings,
          })
        : null,
    [image],
  );

  const paneWidth = viewMode === "side" ? Math.max(140, (size.width - 18) / 2) : size.width;
  const fitScale =
    image && paneWidth > 0 && size.height > 0
      ? Math.max(0.02, Math.min((paneWidth - 56) / image.width, (size.height - 104) / image.height))
      : 1;
  const scale = image ? (fit ? fitScale : zoom) : 1;
  const offset =
    image && size.width > 0
      ? fit
        ? {
            x: (paneWidth - image.width * scale) / 2,
            y: (size.height - image.height * scale) / 2,
          }
        : pan
      : { x: 0, y: 0 };

  useEffect(() => {
    if (!centerPending || !image || size.width === 0) return;
    setView({
      pan: {
        x: (paneWidth - image.width * zoom) / 2,
        y: (size.height - image.height * zoom) / 2,
      },
      centerPending: false,
    });
  }, [centerPending, image, zoom, paneWidth, size.height, size.width, setView]);

  useEffect(() => {
    if (!surfaceEl || !image) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = surfaceEl.getBoundingClientRect();
      const mx = event.clientX - rect.left;
      const my = event.clientY - rect.top;
      const next = clamp(scale * Math.exp(-event.deltaY * 0.0015), 0.05, 8);
      if (Math.abs(next - scale) < 0.0001) return;
      const ratio = next / scale;
      const originX = fit ? (paneWidth - image.width * scale) / 2 : pan.x;
      const originY = fit ? (size.height - image.height * scale) / 2 : pan.y;
      setView({
        fit: false,
        zoom: next,
        pan: { x: mx - (mx - originX) * ratio, y: my - (my - originY) * ratio },
      });
    };
    surfaceEl.addEventListener("wheel", onWheel, { passive: false });
    return () => surfaceEl.removeEventListener("wheel", onWheel);
  }, [surfaceEl, image, scale, pan, fit, paneWidth, size.height, setView]);

  useEffect(() => {
    if (!showFaces || !image || image.facesScanned) return;
    let cancelled = false;
    void (async () => {
      try {
        const blob = await (await fetch(image.originalUrl)).blob();
        const bitmap = await createImageBitmap(blob);
        const faces = await detectFaceCandidates(bitmap);
        bitmap.close();
        if (cancelled) return;
        useStudio.getState().patchImage(image.id, { faces, facesScanned: true });
      } catch {
        /* detection is best-effort */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [showFaces, image]);

  if (!image) {
    return (
      <div className="relative min-h-0 min-w-0 flex-1">
        <div className="studio-surface absolute inset-0">
          <DropZone />
        </div>
      </div>
    );
  }

  const resultSrc = image.resultUrl ?? image.originalUrl;
  const showResult = Boolean(image.resultUrl);
  const singleSrc = showOriginal || !showResult ? image.originalUrl : resultSrc;
  const overlays = (
    <>
      {showFaces ? <FaceOverlay faces={image.faces} /> : null}
      {cropTool && image.crop ? (
        <CropOverlay
          crop={image.crop}
          width={image.width}
          height={image.height}
          scale={scale}
          aspect={image.cropAspect}
          onChange={(crop) => setCrop(image.id, crop)}
        />
      ) : null}
    </>
  );

  return (
    <div className="relative min-h-0 min-w-0 flex-1">
      <ToolRail />
      <div
        ref={attachSurface}
        onPointerDown={(event) => {
          if (event.button !== 0 && event.button !== 1) return;
          dragRef.current = { x: offset.x, y: offset.y, startX: event.clientX, startY: event.clientY };
          (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
          setDragging(true);
        }}
        onPointerMove={(event) => {
          if (!dragRef.current) return;
          setView({
            fit: false,
            pan: {
              x: dragRef.current.x + (event.clientX - dragRef.current.startX),
              y: dragRef.current.y + (event.clientY - dragRef.current.startY),
            },
          });
        }}
        onPointerUp={() => {
          dragRef.current = null;
          setDragging(false);
        }}
        onPointerCancel={() => {
          dragRef.current = null;
          setDragging(false);
        }}
        onDoubleClick={() => setView(fit ? { fit: false, zoom: 1, centerPending: true } : { fit: true })}
        className={cn(
          "studio-surface absolute inset-0 select-none overflow-hidden [touch-action:none]",
          dragging ? "cursor-grabbing" : "cursor-grab",
        )}
      >
        {viewMode === "split" ? (
          <>
            <ImagePane
              src={image.originalUrl}
              width={image.width}
              height={image.height}
              offset={offset}
              scale={scale}
              clip={`inset(0 ${100 - split}% 0 0)`}
            />
            <ImagePane
              src={resultSrc}
              width={image.width}
              height={image.height}
              offset={offset}
              scale={scale}
              clip={`inset(0 0 0 ${split}%)`}
            />
            <div className="pointer-events-none absolute inset-0">
              <div
                className="absolute left-0 top-0"
                style={{
                  width: image.width,
                  height: image.height,
                  transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${scale})`,
                  transformOrigin: "0 0",
                }}
              >
                {overlays}
              </div>
            </div>
          </>
        ) : viewMode === "side" ? (
          <div className="flex h-full w-full items-center justify-center gap-[18px]">
            <div className="relative h-full overflow-hidden rounded-lg border border-line/60" style={{ width: paneWidth }}>
              <ImagePane
                src={image.originalUrl}
                width={image.width}
                height={image.height}
                offset={offset}
                scale={scale}
              >
                {overlays}
              </ImagePane>
              <span className="pointer-events-none absolute left-2 top-2 rounded-full border border-white/10 bg-ink-950/75 px-2 py-1 text-[12px] font-medium uppercase tracking-[0.14em] text-zinc-400">
                Original
              </span>
            </div>
            <div className="relative h-full overflow-hidden rounded-lg border border-accent/25" style={{ width: paneWidth }}>
              <ImagePane
                src={resultSrc}
                width={image.width}
                height={image.height}
                offset={offset}
                scale={scale}
              />
              <span className="pointer-events-none absolute left-2 top-2 rounded-full border border-accent/30 bg-accent/12 px-2 py-1 text-[12px] font-semibold uppercase tracking-[0.14em] text-accent">
                {showResult ? "4K upscaled" : "Awaiting upscale"}
              </span>
            </div>
          </div>
        ) : (
          <>
            <ImagePane
              src={singleSrc}
              width={image.width}
              height={image.height}
              offset={offset}
              scale={scale}
            />
            <div className="pointer-events-none absolute inset-0">
              <div
                className="absolute left-0 top-0"
                style={{
                  width: image.width,
                  height: image.height,
                  transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${scale})`,
                  transformOrigin: "0 0",
                }}
              >
                {overlays}
              </div>
            </div>
            <span className="pointer-events-none absolute left-3 top-3 flex items-center gap-2 rounded-full border border-white/10 bg-ink-950/75 px-3 py-1 text-[12px] font-medium text-zinc-300 backdrop-blur">
              <span
                className={cn("h-1.5 w-1.5 rounded-full", showOriginal || !showResult ? "bg-zinc-500" : "bg-accent")}
              />
              {showOriginal || !showResult ? "Original" : "4K upscaled"}
            </span>
          </>
        )}

        {viewMode === "split" && !panTool ? (
          <SplitSlider
            split={split}
            onChange={(value) => setView({ split: value })}
            containerRef={surfaceRef}
            leftLabel="Original"
            rightLabel={showResult ? "4K Upscaled" : "Awaiting upscale"}
            badge={showResult && plan ? `${plan.width}px` : undefined}
          />
        ) : null}

        {viewMode === "split" && (!showResult || showOriginal) ? (
          <span className="pointer-events-none absolute right-3 top-3 hidden rounded-full border border-line bg-ink-950/80 px-3 py-1 text-[12px] text-zinc-400 sm:block">
            {status === "processing" ? "Rendering preview" : "Run an upscale to compare"}
          </span>
        ) : null}

        <div className="pointer-events-none absolute bottom-3 left-16 z-20 flex items-center gap-2 rounded-lg border border-line bg-ink-950/75 px-2 py-1 font-mono text-[12px] text-zinc-500 backdrop-blur">
          <span className="text-zinc-300">{Math.round(scale * 100)}%</span>
          <span className="h-3 w-px bg-line" />
          <span>
            {image.width}×{image.height}
          </span>
          {image.crop ? (
            <>
              <span className="h-3 w-px bg-line" />
              <span className="text-accent">cropped</span>
            </>
          ) : null}
          {showFaces ? (
            <>
              <span className="h-3 w-px bg-line" />
              <span className="flex items-center gap-1 text-info">
                <ScanFace className="h-3 w-3" /> {image.faces.length}
              </span>
            </>
          ) : null}
        </div>

        {cropTool ? (
          <div
            onPointerDown={(event) => event.stopPropagation()}
            className="no-scrollbar absolute bottom-3 left-1/2 z-30 max-w-[calc(100vw-16px)] -translate-x-1/2 overflow-x-auto rounded-xl border border-line bg-ink-850/95 p-2 shadow-panel backdrop-blur animate-slide-up"
          >
            <div className="flex items-center gap-1">
              <span className="hidden px-2 text-[12px] uppercase tracking-[0.16em] text-zinc-500 sm:inline">Aspect</span>
              {ASPECTS.map((aspect) => (
                <button
                  key={aspect.id}
                  type="button"
                  onClick={() => setCropAspect(image.id, aspect.id)}
                  className={cn(
                    "min-h-11 rounded px-2 py-1 font-mono text-[12px] transition-colors",
                    image.cropAspect === aspect.id
                      ? "bg-accent/15 text-accent"
                      : "text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-100",
                  )}
                >
                  {aspect.label}
                </button>
              ))}
              <span className="mx-0.5 h-5 w-px bg-line" />
              <Button
                size="sm"
                variant="ghost"
                onClick={() => setCropAspect(image.id, "free")}
                disabled={!image.crop}
              >
                Clear
              </Button>
              <Button size="sm" variant="secondary" onClick={() => setView({ cropTool: false })}>
                Done
              </Button>
            </div>
          </div>
        ) : null}

        <ProcessingOverlay />

        {status === "processing" && !image.resultUrl ? (
          <div className="pointer-events-none absolute inset-0 bg-ink-950/15" />
        ) : null}
        {status === "processing" && !image.resultUrl ? (
          <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2">
            <div className="flex items-center gap-2 rounded-full border border-line bg-ink-900/85 px-3 py-2 text-[12px] text-zinc-300 backdrop-blur">
              <LoaderCircle className="h-4 w-4 animate-spin text-accent" />
              Building {plan?.width}×{plan?.height} render
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}
