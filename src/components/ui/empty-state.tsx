import type { AriaRole, ReactNode } from "react";
import { cn } from "@/lib/utils";

type EmptyStateTone = "accent" | "warning" | "danger";

interface EmptyStateProps {
  title?: ReactNode;
  description?: ReactNode;
  icon?: ReactNode;
  tone?: EmptyStateTone;
  action?: ReactNode;
  compact?: boolean;
  className?: string;
  role?: AriaRole;
}

export function EmptyState({
  title,
  description,
  icon,
  tone = "accent",
  action,
  compact = false,
  className,
  role,
}: EmptyStateProps) {
  return (
    <div
      className={cn("empty-state", compact && "compact", className)}
      role={role}
    >
      <div>
        {icon ? (
          <div className={cn("empty-state-icon", tone)}>{icon}</div>
        ) : null}
        {title ? <h3>{title}</h3> : null}
        {description ? <p>{description}</p> : null}
        {action ? <div className="empty-state-action">{action}</div> : null}
      </div>
    </div>
  );
}
