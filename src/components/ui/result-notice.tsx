import { CheckCircle2, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";

interface ResultNoticeProps {
  ok: boolean;
  title: string;
  detail?: string;
  className?: string;
}

export function ResultNotice({
  ok,
  title,
  detail,
  className,
}: ResultNoticeProps) {
  const Icon = ok ? CheckCircle2 : TriangleAlert;

  return (
    <div
      className={cn("result-notice", ok ? "success" : "danger", className)}
      role="status"
    >
      <div className="result-notice-title">
        <Icon size={16} />
        {title}
      </div>
      {detail ? <div className="result-notice-detail">{detail}</div> : null}
    </div>
  );
}
