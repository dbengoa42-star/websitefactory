import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export type Tone = "neutral" | "good" | "warn" | "bad" | "info";
const TONES: Record<Tone, string> = { neutral: "bg-muted text-muted-foreground", good: "bg-good-soft text-good", warn: "bg-warn-soft text-warn", bad: "bg-bad-soft text-bad", info: "bg-info-soft text-info" };
export const Badge = ({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) => (
  <span className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-xs font-medium", TONES[tone], className)}>{children}</span>
);
const MAP: Record<string, Tone> = {
  PUBLISHED: "good", READY: "good", COMPLETED: "good", VERIFIED: "good", LIVE: "good", DONE: "good", CONNECTED: "good", APPROVED: "info", SCHEDULED: "info", RUNNING: "info", GENERATING: "info", BUILDING: "info", GETTING_READY: "info",
  IN_REVIEW: "warn", CHANGES_REQUESTED: "warn", NEEDS_REVIEW: "warn", REQUIRES_REVIEW: "warn", PENDING_DNS: "warn", NEEDS_ATTENTION: "bad", ERROR: "bad", FAILED: "bad",
};
export const StatusBadge = ({ status, labels }: { status: string; labels: Record<string, string> }) => <Badge tone={MAP[status]}>{labels[status] ?? status}</Badge>;
export const ScoreBadge = ({ score }: { score: number | null | undefined }) => (score == null ? <span className="text-muted-foreground">—</span> : <Badge tone={score >= 75 ? "good" : score >= 50 ? "warn" : "bad"} className="tabular">{score}/100</Badge>);
