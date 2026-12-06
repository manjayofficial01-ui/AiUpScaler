"use client";

import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Section({
  title,
  hint,
  action,
  children,
  className,
}: {
  title: string;
  hint?: string;
  action?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn("space-y-2.5 border-t border-line-soft pt-4 first:border-0 first:pt-0", className)}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <h2 className="text-[10px] font-semibold uppercase tracking-[0.16em] text-zinc-500">{title}</h2>
          {hint ? <span className="text-[9px] text-zinc-600">{hint}</span> : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
