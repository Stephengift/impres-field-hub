import { cn } from "@/lib/utils";
import { STATUS_LABEL, type VisitStatus } from "@/lib/store";

const STATUS_STYLE: Record<VisitStatus, string> = {
  "on-track": "bg-[#e6f4ea] text-[#137333] ring-[#137333]/15",
  "due-soon": "bg-[#fef7e0] text-[#b06000] ring-[#b06000]/15",
  overdue: "bg-[#fce8e6] text-[#c5221f] ring-[#c5221f]/15",
  "never-visited": "bg-[#f1f3f4] text-[#5f6368] ring-[#5f6368]/15",
};

const DOT_STYLE: Record<VisitStatus, string> = {
  "on-track": "bg-[#1e8e3e]",
  "due-soon": "bg-[#f9ab00]",
  overdue: "bg-[#d93025]",
  "never-visited": "bg-slate-400",
};

export function StatusBadge({ status, className }: { status: VisitStatus; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset whitespace-nowrap",
        STATUS_STYLE[status],
        className,
      )}
    >
      <span className={cn("size-1.5 rounded-full", DOT_STYLE[status])} />
      {STATUS_LABEL[status]}
    </span>
  );
}

/** Colour for a 1–5 score: green = strong, blue = meets, amber = developing, red = needs significant development. */
export function scoreTone(score: number): string {
  if (score >= 4) return "bg-[#e6f4ea] text-[#137333] ring-[#137333]/15";
  if (score >= 3) return "bg-[#e8f0fe] text-[#1967d2] ring-[#1967d2]/15";
  if (score >= 2) return "bg-[#fef7e0] text-[#b06000] ring-[#b06000]/15";
  return "bg-[#fce8e6] text-[#c5221f] ring-[#c5221f]/15";
}

export function ScoreBadge({ score, className }: { score: number; className?: string }) {
  return (
    <span
      className={cn(
        "inline-flex min-w-10 items-center justify-center rounded-md px-1.5 py-0.5 text-sm font-semibold tabular-nums ring-1 ring-inset",
        scoreTone(score),
        className,
      )}
    >
      {score.toFixed(1)}
    </span>
  );
}
