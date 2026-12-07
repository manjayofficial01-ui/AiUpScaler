"use client";

import { ImagePlus } from "lucide-react";
import { useEffect, useState } from "react";
import { loadApiConfig } from "@/lib/client-job";
import { loadAiConfig } from "@/lib/client-ai";
import { useStudio } from "@/lib/store";
import { TooltipProvider } from "@/components/ui/tooltip";
import { Toaster } from "@/components/ui/toaster";
import { Filmstrip } from "./Filmstrip";
import { InspectorPanel } from "./InspectorPanel";
import { TopBar } from "./TopBar";
import { Viewport } from "./Viewport";

export default function Studio() {
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    void loadApiConfig();
    void loadAiConfig();
    // Register the install/service worker in production builds only.
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
  }, []);

  useEffect(() => {
    let depth = 0;
    const hasFiles = (event: DragEvent) =>
      Array.from(event.dataTransfer?.types ?? []).includes("Files");

    const onDragEnter = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      depth += 1;
      setDragging(true);
    };
    const onDragOver = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
    };
    const onDragLeave = () => {
      depth = Math.max(0, depth - 1);
      if (depth === 0) setDragging(false);
    };
    const onDrop = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      depth = 0;
      setDragging(false);
      const files = Array.from(event.dataTransfer?.files ?? []);
      if (files.length) void useStudio.getState().addFiles(files);
    };

    window.addEventListener("dragenter", onDragEnter);
    window.addEventListener("dragover", onDragOver);
    window.addEventListener("dragleave", onDragLeave);
    window.addEventListener("drop", onDrop);
    return () => {
      window.removeEventListener("dragenter", onDragEnter);
      window.removeEventListener("dragover", onDragOver);
      window.removeEventListener("dragleave", onDragLeave);
      window.removeEventListener("drop", onDrop);
    };
  }, []);

  useEffect(() => {
    const isTyping = (target: EventTarget | null) => {
      const element = target as HTMLElement | null;
      return Boolean(
        element &&
          (element.tagName === "INPUT" ||
            element.tagName === "TEXTAREA" ||
            element.tagName === "SELECT" ||
            element.isContentEditable),
      );
    };

    const onKeyDown = (event: KeyboardEvent) => {
      if (isTyping(event.target)) return;
      const state = useStudio.getState();
      const meta = event.metaKey || event.ctrlKey;

      if (meta && event.key.toLowerCase() === "e") {
        event.preventDefault();
        state.setView({ exportOpen: !state.exportOpen });
        return;
      }
      if (meta) return;

      // WCAG 2.1.4: single-character shortcuts must be disableable.
      if (!state.shortcutsEnabled) return;

      switch (event.key) {
        case " ":
          event.preventDefault();
          if (!state.showOriginal) state.setView({ showOriginal: true });
          break;
        case "Escape":
          state.setView({ exportOpen: false, cropTool: false });
          break;
        case "+":
        case "=":
          event.preventDefault();
          state.zoomTo(Math.min(8, (state.fit ? 1 : state.zoom) * 1.5));
          break;
        case "-":
        case "_":
          event.preventDefault();
          state.zoomTo(Math.max(0.1, (state.fit ? 1 : state.zoom) / 1.5));
          break;
        case "0":
          state.zoomTo(null);
          break;
        case "1":
          state.zoomTo(1);
          break;
        case "2":
          state.zoomTo(2);
          break;
        case "4":
          state.zoomTo(4);
          break;
        case "f":
        case "F":
          state.setView({ showFaces: !state.showFaces });
          break;
        case "c":
        case "C":
          state.setView({ cropTool: !state.cropTool, panTool: false });
          break;
        case "h":
        case "H":
          state.setView({ panTool: !state.panTool });
          break;
        case "r":
        case "R":
          state.setView({
            fit: true,
            zoom: 1,
            pan: { x: 0, y: 0 },
            split: 50,
            showOriginal: false,
            panTool: false,
            viewMode: "split",
          });
          break;
        default:
          break;
      }
    };

    const onKeyUp = (event: KeyboardEvent) => {
      if (event.key === " ") {
        const state = useStudio.getState();
        if (state.showOriginal) state.setView({ showOriginal: false });
      }
    };

    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
    };
  }, []);

  return (
    <TooltipProvider delayDuration={260} skipDelayDuration={200}>
      <div className="flex h-dvh flex-col overflow-hidden bg-ink-950">
        <TopBar />
        <main className="relative flex min-h-0 flex-1">
          <Viewport />
          <InspectorPanel />
        </main>
        <Filmstrip />
        <Toaster />

        {dragging ? (
          <div className="pointer-events-none fixed inset-0 z-[70] flex items-center justify-center bg-ink-950/70 backdrop-blur-sm">
            <div className="flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-accent/60 bg-ink-900/85 px-14 py-10 shadow-panel">
              <div className="grid h-12 w-12 place-items-center rounded-xl bg-accent/12">
                <ImagePlus className="h-6 w-6 text-accent" />
              </div>
              <p className="text-[13px] font-medium text-zinc-100">Drop to add frames</p>
              <p className="text-[10px] text-zinc-500">Any image format · no file cap · no batch limit</p>
            </div>
          </div>
        ) : null}
      </div>
    </TooltipProvider>
  );
}
