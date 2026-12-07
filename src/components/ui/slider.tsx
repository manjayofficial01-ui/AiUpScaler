"use client";

import * as SliderPrimitive from "@radix-ui/react-slider";
import * as React from "react";
import { forwardRef } from "react";
import { cn } from "@/lib/utils";

export const Slider = forwardRef<
  React.ComponentRef<typeof SliderPrimitive.Root>,
  React.ComponentPropsWithoutRef<typeof SliderPrimitive.Root>
>(({ className, ...props }, ref) => (
  <SliderPrimitive.Root
    ref={ref}
    className={cn("relative flex min-h-11 w-full touch-none select-none items-center py-3", className)}
    {...props}
  >
    <SliderPrimitive.Track className="relative h-1 w-full grow overflow-hidden rounded-full bg-white/[0.08]">
      <SliderPrimitive.Range className="absolute h-full rounded-full bg-gradient-to-r from-accent-deep to-accent" />
    </SliderPrimitive.Track>
    <SliderPrimitive.Thumb
      className="block h-5 w-5 rounded-full border-2 border-accent-deep bg-white shadow-[0_1px_6px_rgba(0,0,0,0.6)] transition-transform hover:scale-110 disabled:opacity-50"
      data-radix-slider-thumb
    />
  </SliderPrimitive.Root>
));
Slider.displayName = "Slider";
