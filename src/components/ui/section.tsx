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
    <section className={cn("mt-6 space-y-3 border-t border-line-soft pt-6 first:mt-0 first:border-0 first:pt-0", className)}>
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-baseline gap-2">
          <h2 className="mb-3 text-[12px] font-semibold uppercase tracking-[0.16em] text-zinc-400">{title}</h2>
          {hint ? <span className="text-[12px] text-zinc-600">{hint}</span> : null}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
