"use client";
import Link from "next/link";
import { useOptimistic, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { moveArticleDate } from "@/actions/content";
import { ARTICLE_STATUS } from "@/lib/options";
import { cn } from "@/lib/utils";

type Item = { id: string; title: string; status: string; date: string };
const DOT: Record<string, string> = { PUBLISHED: "bg-good", SCHEDULED: "bg-info", APPROVED: "bg-info", IN_REVIEW: "bg-warn", CHANGES_REQUESTED: "bg-warn", GENERATING: "bg-info" };
const day = (iso: string) => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Madrid" }).format(new Date(iso));

export function CalendarGrid({ siteId, month, items, canEdit }: { siteId: string; month: string; items: Item[]; canEdit: boolean }) {
  const router = useRouter();
  const [, start] = useTransition();
  const [list, move] = useOptimistic(items, (s, x: { id: string; date: string }) => s.map((i) => (i.id === x.id ? { ...i, date: x.date } : i)));
  const [over, setOver] = useState("");
  const [y, m] = month.split("-").map(Number) as [number, number];
  const offset = (new Date(Date.UTC(y, m - 1, 1)).getUTCDay() + 6) % 7;
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const today = day(new Date().toISOString());
  const drop = (id: string, d: string) => {
    const it = items.find((i) => i.id === id);
    if (!it || day(it.date) === d) return;
    const date = `${d}T${it.date.slice(11)}`;
    start(async () => { move({ id, date }); const r = await moveArticleDate({ siteId, articleId: id, date: new Date(date) }); if (r.ok) router.refresh(); else toast.error(r.error); });
  };
  return (
    <>
      <div aria-hidden className="hidden grid-cols-7 pb-2 text-[13px] text-muted-foreground md:grid">{["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"].map((d) => <span key={d} className="px-2">{d}</span>)}</div>
      <ol className="grid gap-px overflow-hidden rounded-md border bg-border md:grid-cols-7">
        {Array.from({ length: offset }, (_, i) => <li key={`e${i}`} aria-hidden className="hidden bg-muted/60 md:block" />)}
        {Array.from({ length: days }, (_, i) => {
          const d = `${month}-${String(i + 1).padStart(2, "0")}`;
          const its = list.filter((x) => day(x.date) === d);
          return (
            <li key={d} onDragOver={canEdit ? (e) => { e.preventDefault(); setOver(d); } : undefined} onDragLeave={() => setOver("")} onDrop={(e) => { setOver(""); drop(e.dataTransfer.getData("text/plain"), d); }} className={cn("min-w-0 bg-card p-2 md:min-h-28", !its.length && "max-md:hidden", over === d && "bg-info-soft")}>
              <span className={cn("tabular text-[13px]", d === today ? "rounded-full bg-primary px-1.5 font-medium text-primary-foreground" : "text-muted-foreground")}>{i + 1}</span>
              <ul className="mt-1 grid gap-1">{its.map((x) => <li key={x.id}><Link href={`/sites/${siteId}/articles/${x.id}`} draggable={canEdit && x.status !== "PUBLISHED"} onDragStart={(e) => e.dataTransfer.setData("text/plain", x.id)} title={`${x.title} (${ARTICLE_STATUS[x.status]})`} className="flex gap-1.5 rounded border bg-background px-1.5 py-1 text-xs hover:border-foreground/30"><span className={cn("mt-1 size-1.5 shrink-0 rounded-full", DOT[x.status] ?? "bg-muted-foreground")} /><span className="line-clamp-2">{x.title}<span className="sr-only"> ({ARTICLE_STATUS[x.status]})</span></span></Link></li>)}</ul>
            </li>
          );
        })}
      </ol>
      {!list.length && <p className="pt-4 text-muted-foreground md:hidden">No hay artículos este mes.</p>}
      <ul className="mt-3 flex flex-wrap gap-4 text-[13px] text-muted-foreground">{[["bg-muted-foreground", "Idea"], ["bg-warn", "Por revisar"], ["bg-info", "Aprobado o programado"], ["bg-good", "Publicado"]].map(([c, l]) => <li key={l} className="flex items-center gap-1.5"><span className={cn("size-1.5 rounded-full", c)} />{l}</li>)}</ul>
    </>
  );
}
