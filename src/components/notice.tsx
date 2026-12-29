import { CircleAlert, CircleCheck, Info, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

const STYLE = { info: ["bg-info-soft", "text-info", Info], warn: ["bg-warn-soft", "text-warn", TriangleAlert], bad: ["bg-bad-soft", "text-bad", CircleAlert], good: ["bg-good-soft", "text-good", CircleCheck] } as const;
export function Notice({ tone = "info", children, className }: { tone?: keyof typeof STYLE; children: ReactNode; className?: string }) {
  const [bg, fg, Icon] = STYLE[tone];
  return <div role={tone === "bad" ? "alert" : undefined} className={cn("flex gap-3 rounded-lg p-4", bg, className)}><Icon className={cn("mt-0.5 size-4 shrink-0", fg)} /><div className="grid min-w-0 gap-1">{children}</div></div>;
}
