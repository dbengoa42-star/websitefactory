import Link from "next/link";
import { AdsForm } from "@/components/ads-form";
import { Checklist } from "@/components/checklist";
import { SyncButton } from "@/components/site-forms";
import { Notice } from "@/components/notice";
import { StatusBadge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { ADSENSE_STATUS, PLACEMENTS } from "@/lib/options";
import { formatDate, formatMoney, formatNumber } from "@/lib/utils";
import { db } from "@/server/db";
import { connections } from "@/server/integrations/credentials";
import { metricsFor } from "@/server/metrics";
import { siteHealth } from "@/server/site/compliance";
import { sitePage, type SiteParams } from "@/server/site-page";

export default async function Page({ params }: SiteParams) {
  const { s, site, canEdit, canAdmin } = await sitePage((await params).siteId);
  const [slots, health, m, conn] = await Promise.all([db.adSlot.findMany({ where: { siteId: site.id } }), siteHealth(site.id), metricsFor([site.id], 28), connections(s.workspace.id)]);
  const t = m.total;
  const keys = Object.keys(PLACEMENTS) as (typeof slots)[number]["placement"][];
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_22rem]">
      <div className="grid gap-6">
        <Notice><p>Google decide si aprueba una web, y ninguna herramienta puede garantizarlo. Aquí preparas lo que piden sus políticas y ves el estado que devuelve AdSense.</p></Notice>
        <AdsForm siteId={site.id} disabled={!canAdmin} initial={{ publisherId: site.publisherId ?? "", adsEnabled: site.adsEnabled, autoAds: site.autoAds, consentMode: site.consentMode, adsTxtExtra: site.adsTxtExtra, slots: keys.map((placement) => { const x = slots.find((y) => y.placement === placement); return { placement, slotId: x?.slotId ?? "", enabled: x?.enabled ?? false, device: x?.device ?? "ALL" }; }) }} />
      </div>
      <div className="grid gap-6">
        <Card><CardHeader title="Estado"><StatusBadge status={site.adsenseStatus} labels={ADSENSE_STATUS} /></CardHeader><CardBody className="grid gap-4">
          <p className="text-[13px] text-muted-foreground">{site.adsenseSyncedAt ? `Consultado en AdSense: ${formatDate(site.adsenseSyncedAt, true)}` : conn.google ? "Se consultará en la próxima sincronización. La web debe estar añadida en tu cuenta de AdSense." : <><Link href="/integrations" className="text-info hover:underline">Conecta Google</Link> para leer el estado y los ingresos reales.</>}</p>
          {t.hasAdsense && <dl className="grid grid-cols-2 gap-3">{[["Ingresos, 28 días", formatMoney(t.earnings, t.currency ?? "EUR")], ["RPM", t.rpm === null ? "—" : formatMoney(t.rpm, t.currency ?? "EUR")], ["Impresiones", formatNumber(t.adImpressions)], ["CTR", t.adCtr === null ? "—" : `${(t.adCtr * 100).toLocaleString("es-ES", { maximumFractionDigits: 2 })} %`]].map(([k, v]) => <div key={k}><dt className="text-[13px] text-muted-foreground">{k}</dt><dd className="font-semibold">{v}</dd></div>)}</dl>}
          {canEdit && conn.google && <div><SyncButton siteId={site.id} /></div>}
        </CardBody></Card>
        <Card><CardHeader title="Preparación" description="Comprobaciones antes de pedir la revisión." /><CardBody><Checklist items={health.checks} siteId={site.id} /></CardBody></Card>
      </div>
    </div>
  );
}
