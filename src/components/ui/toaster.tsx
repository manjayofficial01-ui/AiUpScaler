"use client";

import { TriangleAlert, CircleCheck, Info, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { dismissToast, useToasts } from "@/lib/toast";

export function Toaster() {
  const toasts = useToasts();

  return (
    <div
      aria-live="polite"
      aria-atomic="false"
      className="pointer-events-none fixed bottom-[152px] left-4 z-[90] flex w-[320px] flex-col gap-2"
    >
      {toasts.map((item) => {
        const Icon = item.variant === "error" ? TriangleAlert : item.variant === "success" ? CircleCheck : Info;
        return (
          <div
            key={item.id}
            className={cn(
              "pointer-events-auto flex items-start gap-3 rounded-xl border p-3 shadow-panel backdrop-blur-xl animate-slide-up",
              item.variant === "error"
                ? "border-danger/30 bg-[#1a0f13]/95"
                : item.variant === "success"
                  ? "border-success/25 bg-[#0d1714]/95"
                  : "border-line bg-ink-850/95",
            )}
          >
            <Icon
              className={cn(
                "mt-1 h-4 w-4 shrink-0",
                item.variant === "error" ? "text-danger" : item.variant === "success" ? "text-success" : "text-info",
              )}
            />
            <div className="min-w-0 flex-1">
              <p className="text-[12px] font-medium text-zinc-100">{item.title}</p>
              {item.description ? (
                <p className="mt-1 text-[12px] leading-snug text-zinc-400">{item.description}</p>
              ) : null}
            </div>
            <button
              type="button"
              onClick={() => dismissToast(item.id)}
              className="min-h-11 min-w-11 rounded p-2 text-zinc-400 transition-colors hover:text-zinc-100"
              aria-label="Dismiss notification"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}
