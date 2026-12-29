import Link from "next/link";
import { confirmLegal } from "@/actions/sites";
import { ActionButton } from "@/components/action-button";
import { Checklist } from "@/components/checklist";
import { Notice } from "@/components/notice";
import { LegalForm } from "@/components/site-forms";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { legalSchema, readJson } from "@/lib/site-config";
import { formatDate } from "@/lib/utils";
import { db } from "@/server/db";
import { siteHealth } from "@/server/site/compliance";
import { sitePage, type SiteParams } from "@/server/site-page";

export default async function Page({ params }: SiteParams) {
  const { site, canAdmin } = await sitePage((await params).siteId);
  const [health, pages] = await Promise.all([siteHealth(site.id), db.page.findMany({ where: { siteId: site.id, type: { in: ["PRIVACY", "COOKIES", "LEGAL"] } }, select: { id: true, title: true } })]);
  const groups = [...new Set(health.checks.map((c) => c.group))];
  return (
    <div className="grid gap-6">
      <Notice tone="warn"><p>Los textos legales son un punto de partida generado a partir de tus datos. No garantizan el cumplimiento en ninguna jurisdicción: revísalos o pide que los revise un profesional.</p></Notice>
      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Card><CardHeader title="Titular de la web" description="Aparece en el aviso legal y en la política de privacidad." /><CardBody><LegalForm siteId={site.id} disabled={!canAdmin} initial={readJson(legalSchema, site.legal, {})} /></CardBody></Card>
        <Card><CardHeader title="Revisión de los textos" /><CardBody className="grid gap-4">
          <ul className="grid gap-2">{pages.map((p) => <li key={p.id}><Link href={`/sites/${site.id}/pages/${p.id}`} className="text-info hover:underline">{p.title}</Link></li>)}</ul>
          <p className="text-muted-foreground">{site.legalReviewedAt ? `Confirmaste la revisión: ${formatDate(site.legalReviewedAt, true)}. Si cambias algún texto habrá que confirmarla otra vez.` : "Léelos completos antes de confirmar."}</p>
          {canAdmin && !site.legalReviewedAt && <div><ActionButton action={confirmLegal.bind(null, { siteId: site.id })} success="Revisión confirmada">He revisado los textos</ActionButton></div>}
        </CardBody></Card>
      </div>
      <Card><CardHeader title="Comprobaciones de calidad y políticas" description="Incluye recomendaciones nuestras. Superarlas no asegura la aprobación de AdSense." /><CardBody className="grid gap-8 md:grid-cols-2">{groups.map((g) => <section key={g}><h3 className="mb-3 font-medium">{g}</h3><Checklist items={health.checks.filter((c) => c.group === g)} siteId={site.id} /></section>)}</CardBody></Card>
    </div>
  );
}
