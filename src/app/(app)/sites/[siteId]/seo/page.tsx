import Link from "next/link";
import { Checklist } from "@/components/checklist";
import { InspectForm, RedirectsEditor, SeoForm, SitemapButton, SyncButton } from "@/components/site-forms";
import { ScoreBadge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { Table, Td, Th, Tr } from "@/components/ui/table";
import { readJson, seoSchema } from "@/lib/site-config";
import { db } from "@/server/db";
import { publicMessage } from "@/server/errors";
import { Google } from "@/server/integrations/google";
import { connections } from "@/server/integrations/credentials";
import { siteHealth } from "@/server/site/compliance";
import { sitePage, type SiteParams } from "@/server/site-page";

export default async function Page({ params }: SiteParams) {
  const { s, site, canEdit } = await sitePage((await params).siteId);
  const [health, redirects, conn, articles, domain] = await Promise.all([siteHealth(site.id), db.redirect.findMany({ where: { siteId: site.id }, orderBy: { createdAt: "desc" } }), connections(s.workspace.id), db.article.findMany({ where: { siteId: site.id, status: { not: "ARCHIVED" }, contentHtml: { not: "" } }, select: { id: true, title: true, slug: true, status: true } }), db.domain.findFirst({ where: { siteId: site.id, isPrimary: true, status: "VERIFIED" } })]);
  let properties: string[] = [], gError = "";
  if (conn.google) await new Google(s.workspace.id).properties().then((p) => { properties = p; }, (e) => { gError = publicMessage(e); });
  const worst = articles.map((a) => ({ ...a, score: health.articleScores.get(a.id)?.score ?? 0 })).sort((a, b) => a.score - b.score).slice(0, 10);
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]">
      <div className="grid gap-6">
        <Card><CardHeader title="Configuración" description="Sitemap, robots.txt, canonical, datos estructurados, Open Graph y migas de pan se generan solos en cada publicación." /><CardBody>
          {gError && <p role="alert" className="mb-4 text-bad">{gError}</p>}
          <SeoForm siteId={site.id} disabled={!canEdit} google={conn.google} properties={properties} initial={{ seo: readJson(seoSchema, site.seo, {}), gaMeasurementId: site.gaMeasurementId ?? "", ga4PropertyId: site.ga4PropertyId ?? "", gscProperty: site.gscProperty ?? "" }} />
        </CardBody></Card>
        <Card><CardHeader title="Google Search Console" description="Google decide qué páginas indexa y cuándo.">{canEdit && conn.google && <><SitemapButton siteId={site.id} /><SyncButton siteId={site.id} /></>}</CardHeader><CardBody>{conn.google ? (site.gscProperty && domain ? <InspectForm siteId={site.id} paths={["/", ...articles.filter((a) => a.status === "PUBLISHED").map((a) => `/${a.slug}`)]} /> : <p className="text-muted-foreground">Para consultar la indexación hacen falta un dominio verificado y una propiedad elegida arriba.</p>) : <p className="text-muted-foreground"><Link href="/integrations" className="text-info hover:underline">Conecta Google</Link> para enviar el sitemap, consultar la indexación y ver clics e impresiones.</p>}</CardBody></Card>
        <Card><CardHeader title="Redirecciones 301" description="Se crean solas al cambiar la dirección de algo publicado. Aquí puedes añadir otras." /><CardBody><RedirectsEditor siteId={site.id} disabled={!canEdit} items={redirects.map((r) => ({ id: r.id, from: r.fromPath, to: r.toPath }))} /></CardBody></Card>
      </div>
      <div className="grid gap-6">
        <Card><CardHeader title="SEO Score de la web" description="Buenas prácticas propias. No predice posiciones."><ScoreBadge score={health.score.score} /></CardHeader><CardBody><Checklist items={health.score.checks} /></CardBody></Card>
        {worst.length > 0 && <Card><CardHeader title="Artículos con más margen" /><Table className="mt-3"><thead><tr><Th>Artículo</Th><Th>Score</Th></tr></thead><tbody>{worst.map((a) => <Tr key={a.id}><Td><Link href={`/sites/${site.id}/articles/${a.id}`} className="hover:underline">{a.title}</Link></Td><Td><ScoreBadge score={a.score} /></Td></Tr>)}</tbody></Table></Card>}
      </div>
    </div>
  );
}
