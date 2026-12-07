"use client";

import * as SwitchPrimitive from "@radix-ui/react-switch";
import * as React from "react";
import { forwardRef } from "react";
import { cn } from "@/lib/utils";

export const Switch = forwardRef<
  React.ComponentRef<typeof SwitchPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof SwitchPrimitive.Root>
>(({ className, ...props }, ref) => (
  <SwitchPrimitive.Root
    ref={ref}
    className={cn(
      "peer inline-flex h-11 w-20 shrink-0 cursor-pointer items-center rounded-full border border-transparent transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 disabled:cursor-not-allowed disabled:opacity-40 data-[state=checked]:bg-accent data-[state=unchecked]:bg-white/[0.16]",
      className,
    )}
    {...props}
  >
    <SwitchPrimitive.Thumb className="pointer-events-none block h-9 w-9 rounded-full bg-white shadow-sm transition-transform data-[state=checked]:translate-x-10 data-[state=unchecked]:translate-x-0.5 data-[state=checked]:bg-ink-950" />
  </SwitchPrimitive.Root>
));
Switch.displayName = "Switch";
