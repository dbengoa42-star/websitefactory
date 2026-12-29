import Link from "next/link";
import { PlanButton } from "@/components/article-forms";
import { CalendarGrid } from "@/components/calendar-grid";
import { CalendarSettings } from "@/components/calendar-settings";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { readJson, seoSchema } from "@/lib/site-config";
import { db } from "@/server/db";
import { connections } from "@/server/integrations/credentials";
import { sitePage, type SiteParams } from "@/server/site-page";

export default async function Page({ params, searchParams }: SiteParams & { searchParams: Promise<{ mes?: string }> }) {
  const { s, site, canEdit } = await sitePage((await params).siteId);
  const m = /^(\d{4})-(0[1-9]|1[0-2])$/.exec((await searchParams).mes ?? "") ? (await searchParams).mes! : new Date().toISOString().slice(0, 7);
  const start = new Date(`${m}-01T00:00:00Z`);
  const shift = (n: number) => { const d = new Date(start); d.setUTCMonth(d.getUTCMonth() + n); return d; };
  const range = { gte: start, lt: shift(1) };
  const [list, undated, conn] = await Promise.all([
    db.article.findMany({ where: { siteId: site.id, status: { not: "ARCHIVED" }, OR: [{ status: { in: ["PUBLISHED", "SCHEDULED"] }, publishedAt: range }, { status: { notIn: ["PUBLISHED", "SCHEDULED"] }, plannedFor: range }] }, select: { id: true, title: true, status: true, plannedFor: true, publishedAt: true } }),
    db.article.count({ where: { siteId: site.id, plannedFor: null, status: { notIn: ["ARCHIVED", "PUBLISHED", "SCHEDULED"] } } }), connections(s.workspace.id),
  ]);
  const seo = readJson(seoSchema, site.seo, {});
  const items = list.map((a) => ({ id: a.id, title: a.title, status: a.status, date: (["PUBLISHED", "SCHEDULED"].includes(a.status) ? a.publishedAt! : a.plannedFor!).toISOString() }));
  const link = (n: number) => `/sites/${site.id}/calendar?mes=${shift(n).toISOString().slice(0, 7)}`;
  return (
    <div className="grid gap-6">
      <Card>
        <CardHeader title={<span className="inline-block first-letter:uppercase">{new Intl.DateTimeFormat("es-ES", { month: "long", year: "numeric", timeZone: "UTC" }).format(start)}</span>} description={canEdit ? "Arrastra un artículo para cambiarlo de día." : undefined}>
          <Button asChild size="sm" variant="outline"><Link href={link(-1)}>Anterior</Link></Button><Button asChild size="sm" variant="outline"><Link href={link(1)}>Siguiente</Link></Button>{canEdit && conn.ai && <PlanButton siteId={site.id} />}
        </CardHeader>
        <CardBody><CalendarGrid siteId={site.id} month={m} items={items} canEdit={canEdit} />{undated > 0 && <p className="mt-4 text-[13px] text-muted-foreground">{undated} artículos sin fecha. Asígnala en la ficha de cada uno.</p>}</CardBody>
      </Card>
      <Card><CardHeader title="Ritmo de publicación" /><CardBody><CalendarSettings siteId={site.id} disabled={!canEdit} ai={conn.ai} seo={seo} rest={{ gaMeasurementId: site.gaMeasurementId ?? "", ga4PropertyId: site.ga4PropertyId ?? "", gscProperty: site.gscProperty ?? "" }} /></CardBody></Card>
    </div>
  );
}
