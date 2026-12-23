import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

interface FormFieldProps {
  label: ReactNode;
  children: ReactNode;
  className?: string;
}

export function FormField({
  label,
  children,
  className,
}: FormFieldProps) {
  return (
    <label className={cn("block", className)}>
      <span className="form-label">{label}</span>
      {children}
    </label>
  );
}
