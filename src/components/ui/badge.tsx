import { cn } from "@/lib/utils";
import type { HTMLAttributes } from "react";

export function Badge({
  className,
  tone = "default",
  ...props
}: HTMLAttributes<HTMLSpanElement> & {
  tone?: "default" | "accent" | "signal";
}) {
  return (
    <span
      className={cn("chip", tone !== "default" && tone, className)}
      {...props}
    />
  );
}
