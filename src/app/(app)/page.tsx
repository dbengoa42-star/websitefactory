import Link from "next/link";
import { CountBars, TrendChart } from "@/components/charts";
import { Stat, StatGrid } from "@/components/stat";
import { ScoreBadge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, Empty, PageHeader } from "@/components/ui/card";
import { Table, Td, Th, Tr } from "@/components/ui/table";
import { ADSENSE_STATUS, SITE_STATUS } from "@/lib/options";
import { cn, formatDate, formatMoney, formatNumber } from "@/lib/utils";
import { requireSession } from "@/server/auth";
import { db } from "@/server/db";
import { connections } from "@/server/integrations/credentials";
import { metricsFor, publishedPerWeek } from "@/server/metrics";
import { siteHealth } from "@/server/site/compliance";

const RANGES = [7, 28, 90];
const pct = (n: number | null) => (n === null ? null : `${(n * 100).toLocaleString("es-ES", { maximumFractionDigits: 1 })} %`);

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ dias?: string }> }) {
  const s = await requireSession();
  const q = await searchParams;
  const days = RANGES.find((r) => r === Number(q.dias)) ?? 28;
  const sites = await db.site.findMany({ where: { workspaceId: s.workspace.id }, orderBy: { updatedAt: "desc" }, include: { _count: { select: { articles: { where: { status: "PUBLISHED" } } } } } });
  if (!sites.length)
    return (
      <>
        <PageHeader title={`Hola, ${s.user.name.split(" ")[0]}`} description="Crea tu primera web y síguela desde aquí." />
        <Card><Empty title="Todavía no tienes ninguna web"><p>Indica un nicho y la plataforma investiga, diseña y prepara los primeros borradores para que los revises.</p><Button asChild><Link href="/sites/new">Crear web</Link></Button></Empty></Card>
      </>
    );
  const ids = sites.map((x) => x.id);
  const [m, weekly, generated, conn, health] = await Promise.all([
    metricsFor(ids, days), publishedPerWeek(ids), db.article.count({ where: { siteId: { in: ids }, contentHtml: { not: "" } } }), connections(s.workspace.id),
    Promise.all(sites.slice(0, 10).map(async (x) => [x.id, (await siteHealth(x.id)).score.score] as const)).then((e) => new Map(e)),
  ]);
  const t = m.total;
  const missing = conn.google ? { note: "Elige la propiedad en cada web", href: "/sites" } : { note: "Conectar Google", href: "/integrations" };
  const count = (st: string) => sites.filter((x) => x.status === st).length;
  const ready = sites.filter((x) => x.adsenseStatus === "READY").length;
  const cur = t.currency ?? "EUR";
  const clicks = m.daily.filter((d) => d.clicks !== null).map((d) => ({ date: d.date, value: d.clicks }));
  const money = m.daily.filter((d) => d.earnings !== null).map((d) => ({ date: d.date, value: d.earnings }));
  return (
    <>
      <PageHeader title="Panel" description="Estado de todas tus webs.">
        <nav aria-label="Periodo" className="flex rounded-md border bg-card p-0.5">
          {RANGES.map((r) => <Link key={r} href={`/?dias=${r}`} aria-current={r === days ? "true" : undefined} className={cn("rounded px-3 py-1 text-[13px]", r === days ? "bg-accent font-medium" : "text-muted-foreground hover:text-foreground")}>{r} días</Link>)}
        </nav>
      </PageHeader>
      <div className="grid gap-6">
        <StatGrid>
          <Stat label="Webs creadas" value={formatNumber(sites.length)} />
          <Stat label="Publicadas" value={formatNumber(count("PUBLISHED"))} />
          <Stat label="En construcción" value={formatNumber(count("BUILDING"))} />
          <Stat label="Artículos generados" value={formatNumber(generated)} />
          <Stat label="Clics desde Google" value={t.hasSearch ? formatNumber(t.clicks) : null} {...(t.hasSearch ? { note: t.hasAnalytics ? `${formatNumber(t.sessions)} sesiones orgánicas` : undefined } : missing)} />
          <Stat label="Impresiones en Google" value={t.hasSearch ? formatNumber(t.impressions) : null} note={t.hasSearch ? `CTR ${pct(t.ctr) ?? "—"}` : undefined} />
          <Stat label="Ingresos de AdSense" value={t.hasAdsense && !t.mixedCurrency ? formatMoney(t.earnings, cur) : null} {...(t.hasAdsense ? { note: t.mixedCurrency ? "Varias monedas: consulta cada web" : "Estimación de AdSense" } : missing)} />
          <Stat label="RPM de página" value={t.rpm === null || t.mixedCurrency ? null : formatMoney(t.rpm, cur)} note={t.hasAdsense ? `CTR de anuncios ${pct(t.adCtr) ?? "—"}` : `${ready} de ${sites.length} webs listas en AdSense`} />
        </StatGrid>
        <div className="grid gap-6 lg:grid-cols-2">
          <Card><CardHeader title="Clics desde Google" />{clicks.length ? <TrendChart data={clicks} label="clics" /> : <Empty title="Sin datos de Search Console"><p>Los clics aparecerán cuando conectes Google y elijas la propiedad de cada web.</p></Empty>}</Card>
          {money.length && !t.mixedCurrency ? <Card><CardHeader title="Ingresos por día" /><TrendChart data={money} label="ingresos" color={3} currency={cur} /></Card> : <Card><CardHeader title="Artículos publicados por semana" /><CountBars data={weekly} label="artículos" prefix="Semana del " color={2} /></Card>}
        </div>
        <Card>
          <CardHeader title="Evolución de cada web"><Button asChild variant="outline" size="sm"><Link href="/sites">Ver todas</Link></Button></CardHeader>
          <Table className="mt-3">
            <thead><tr><Th>Web</Th><Th>Estado</Th><Th className="text-right">Publicados</Th><Th>SEO Score</Th><Th className="text-right">Clics</Th><Th className="text-right">Ingresos</Th><Th>AdSense</Th><Th>Actualizada</Th></tr></thead>
            <tbody>{sites.slice(0, 10).map((x) => {
              const b = m.bySite.get(x.id)!;
              return <Tr key={x.id}><Td><Link href={`/sites/${x.id}`} className="font-medium hover:underline">{x.name}</Link><p className="max-w-64 truncate text-[13px] text-muted-foreground">{x.niche}</p></Td><Td><StatusBadge status={x.status} labels={SITE_STATUS} /></Td><Td className="tabular text-right">{x._count.articles}</Td><Td><ScoreBadge score={health.get(x.id)} /></Td><Td className="tabular text-right">{b.hasSearch ? formatNumber(b.clicks) : "—"}</Td><Td className="tabular text-right">{b.hasAdsense ? formatMoney(b.earnings, b.currency ?? "EUR") : "—"}</Td><Td><StatusBadge status={x.adsenseStatus} labels={ADSENSE_STATUS} /></Td><Td className="whitespace-nowrap text-muted-foreground">{formatDate(x.updatedAt)}</Td></Tr>;
            })}</tbody>
          </Table>
        </Card>
      </div>
    </>
  );
}
