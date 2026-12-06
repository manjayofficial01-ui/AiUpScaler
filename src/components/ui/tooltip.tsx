"use client";

import * as TooltipPrimitive from "@radix-ui/react-tooltip";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export const TooltipProvider = TooltipPrimitive.Provider;
export const Tooltip = TooltipPrimitive.Root;

export function TooltipContent({
  className,
  side = "right",
  children,
}: {
  className?: string;
  side?: "top" | "right" | "bottom" | "left";
  children: ReactNode;
}) {
  return (
    <TooltipPrimitive.Portal>
      <TooltipPrimitive.Content
        side={side}
        sideOffset={10}
        className={cn(
          "z-[80] flex items-center gap-2 rounded-md border border-line bg-ink-800/95 px-2.5 py-1.5 text-[11px] font-medium text-zinc-200 shadow-panel backdrop-blur animate-in fade-in-0 zoom-in-95",
          className,
        )}
      >
        {children}
      </TooltipPrimitive.Content>
    </TooltipPrimitive.Portal>
  );
}

export function Hint({
  label,
  shortcut,
  side = "right",
  children,
}: {
  label: string;
  shortcut?: string;
  side?: "top" | "right" | "bottom" | "left";
  children: ReactNode;
}) {
  return (
    <Tooltip>
      <TooltipPrimitive.Trigger asChild>{children}</TooltipPrimitive.Trigger>
      <TooltipContent side={side}>
        <span>{label}</span>
        {shortcut ? (
          <kbd className="rounded border border-line-strong bg-ink-900 px-1 font-mono text-[9px] text-zinc-400">
            {shortcut}
          </kbd>
        ) : null}
      </TooltipContent>
    </Tooltip>
  );
}
