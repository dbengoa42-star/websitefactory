import { Check, CircleAlert, Clock, LoaderCircle, Minus } from "lucide-react";
import Link from "next/link";
import { AutoRefresh } from "@/components/auto-refresh";
import { CountBars, TrendChart } from "@/components/charts";
import { Checklist } from "@/components/checklist";
import { LaunchWorkflow, SyncButton } from "@/components/site-forms";
import { Stat, StatGrid } from "@/components/stat";
import { Badge, ScoreBadge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, Empty } from "@/components/ui/card";
import { WorkflowControls } from "@/components/workflow-controls";
import { TASK_STATUS } from "@/lib/options";
import { cn, formatMoney, formatNumber } from "@/lib/utils";
import { STEPS } from "@/lib/workflow";
import { db } from "@/server/db";
import { connections } from "@/server/integrations/credentials";
import { metricsFor, publishedPerWeek } from "@/server/metrics";
import { siteHealth } from "@/server/site/compliance";
import { sitePage, type SiteParams } from "@/server/site-page";

const ICON = { COMPLETED: [Check, "bg-good-soft text-good"], RUNNING: [LoaderCircle, "bg-info-soft text-info [&_svg]:animate-spin"], ERROR: [CircleAlert, "bg-bad-soft text-bad"], NEEDS_REVIEW: [Clock, "bg-warn-soft text-warn"], PENDING: [Minus, "bg-muted text-muted-foreground"] } as const;
const NEXT: Record<string, [string, string]> = { review: ["articles", "Revisar artículos"], compliance: ["compliance", "Completar datos legales"], adsense: ["adsense", "Configurar AdSense"], publish: ["publish", "Ir a Publicación"], articles: ["articles", "Ver artículos"] };

export default async function Page({ params }: SiteParams) {
  const { s, site, canEdit } = await sitePage((await params).siteId);
  const [run, health, m, weekly, counts, conn] = await Promise.all([
    db.workflowRun.findFirst({ where: { siteId: site.id }, orderBy: { createdAt: "desc" }, include: { steps: { orderBy: { position: "asc" } } } }),
    siteHealth(site.id), metricsFor([site.id], 28), publishedPerWeek([site.id]), db.article.groupBy({ by: ["status"], where: { siteId: site.id }, _count: true }), connections(s.workspace.id),
  ]);
  const t = m.total;
  const n = (st: string) => counts.find((c) => c.status === st)?._count ?? 0;
  const cur = run?.steps.find((x) => x.status !== "COMPLETED");
  const next = cur && cur.status === "NEEDS_REVIEW" ? NEXT[cur.key] : undefined;
  const clicks = m.daily.filter((d) => d.clicks !== null).map((d) => ({ date: d.date, value: d.clicks }));
  const money = m.daily.filter((d) => d.earnings !== null).map((d) => ({ date: d.date, value: d.earnings }));
  const why = conn.google ? { note: "Elegir propiedad", href: `/sites/${site.id}/seo` } : { note: "Conectar Google", href: "/integrations" };
  return (
    <div className="grid gap-6">
      <AutoRefresh active={!!run && !run.paused && ["RUNNING", "PENDING"].includes(run.status)} />
      <StatGrid>
        <Stat label="Artículos publicados" value={formatNumber(n("PUBLISHED"))} note={`${n("IN_REVIEW")} por revisar, ${n("SCHEDULED")} programados`} />
        <Stat label="Clics desde Google, 28 días" value={t.hasSearch ? formatNumber(t.clicks) : null} {...(t.hasSearch ? { note: `${formatNumber(t.impressions)} impresiones` } : why)} />
        <Stat label="Ingresos de AdSense, 28 días" value={t.hasAdsense ? formatMoney(t.earnings, t.currency ?? "EUR") : null} {...(t.hasAdsense ? { note: t.rpm === null ? undefined : `RPM ${formatMoney(t.rpm, t.currency ?? "EUR")}` } : why)} />
        <Stat label="SEO Score de la web" value={<ScoreBadge score={health.score.score} />} note="Ver qué mejorar" href={`/sites/${site.id}/seo`} />
      </StatGrid>
      <Card>
        <CardHeader title="Proceso de creación" description={run ? undefined : "Investigación, estructura, diseño, páginas, calendario y primeros artículos. Se detiene cuando necesita tu revisión y publica la web al terminar."}>
          {run && (run.paused ? <Badge>En pausa</Badge> : <StatusBadge status={run.status} labels={TASK_STATUS} />)}
          {run && canEdit && <WorkflowControls runId={run.id} status={run.status} paused={run.paused} />}
        </CardHeader>
        <CardBody>
          {!run ? (canEdit ? (conn.ai ? <LaunchWorkflow siteId={site.id} /> : <p className="text-muted-foreground">Para ponerlo en marcha, <Link href="/integrations" className="text-info hover:underline">conecta tu clave de Claude</Link>. También puedes completar la web a mano.</p>) : <p className="text-muted-foreground">Todavía no se ha iniciado.</p>) : (
            <ol className="grid gap-x-8 gap-y-3 md:grid-cols-2">
              {run.steps.map((st, i) => {
                const [Icon, tone] = ICON[st.status];
                return (
                  <li key={st.id} className="flex gap-3">
                    <span className={cn("grid size-6 shrink-0 place-items-center rounded-full [&_svg]:size-3.5", tone)}><Icon aria-hidden /></span>
                    <div className="min-w-0"><p className={st.status === "PENDING" ? "text-muted-foreground" : "font-medium"}>{i + 1}. {STEPS.find((x) => x.key === st.key)?.label} <span className="sr-only">({TASK_STATUS[st.status]})</span></p>{st.message && <p className={cn("text-[13px]", st.status === "ERROR" ? "text-bad" : "text-muted-foreground")}>{st.message}</p>}</div>
                  </li>
                );
              })}
            </ol>
          )}
          {next && <Button asChild className="mt-5"><Link href={`/sites/${site.id}/${next[0]}`}>{next[1]}</Link></Button>}
        </CardBody>
      </Card>
      <div className="grid gap-6 lg:grid-cols-2">
        {clicks.length > 0 && <Card><CardHeader title="Clics desde Google">{canEdit && <SyncButton siteId={site.id} />}</CardHeader><TrendChart data={clicks} label="clics" /></Card>}
        {money.length > 0 && <Card><CardHeader title="Ingresos por día" /><TrendChart data={money} label="ingresos" color={3} currency={t.currency ?? "EUR"} /></Card>}
        <Card><CardHeader title="Artículos publicados por semana" />{n("PUBLISHED") ? <CountBars data={weekly} label="artículos" prefix="Semana del " color={2} /> : <Empty title="Sin artículos publicados"><p>Aprueba y publica artículos para ver aquí el ritmo.</p></Empty>}</Card>
        <Card><CardHeader title={health.blockers.length ? "Antes de publicar" : "Siguiente mejora"} /><CardBody>{(() => { const list = (health.blockers.length ? health.blockers : health.checks.filter((c) => !c.ok)).slice(0, 5); return list.length ? <Checklist items={list} siteId={site.id} /> : <p className="text-muted-foreground">No queda nada pendiente.</p>; })()}</CardBody></Card>
      </div>
    </div>
  );
}
