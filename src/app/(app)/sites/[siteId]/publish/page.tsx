import { deleteDomain, makePrimary, publishNow, rollbackRelease, verifyDomain } from "@/actions/publishing";
import { backupNow, restoreBackup } from "@/actions/sites";
import { ActionButton } from "@/components/action-button";
import { AutoRefresh } from "@/components/auto-refresh";
import { Checklist } from "@/components/checklist";
import { Notice } from "@/components/notice";
import { DomainForm, TargetForm } from "@/components/publish-forms";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, Empty } from "@/components/ui/card";
import { Table, Td, Th, Tr } from "@/components/ui/table";
import { formatDate, formatNumber } from "@/lib/utils";
import { db } from "@/server/db";
import { env, siteOrigin } from "@/server/env";
import { connections } from "@/server/integrations/credentials";
import { siteHealth } from "@/server/site/compliance";
import { sitePage, type SiteParams } from "@/server/site-page";

const DOMAIN = { PENDING_DNS: "Pendiente de DNS", VERIFIED: "Verificado", ERROR: "Error" };
const RELEASE = { BUILDING: "Publicando", LIVE: "En línea", SUPERSEDED: "Anterior", FAILED: "Error" };
const KIND: Record<string, string> = { manual: "Manual", daily: "Diaria", auto: "Automática", "pre-restore": "Antes de restaurar" };

export default async function Page({ params }: SiteParams) {
  const { s, site, canEdit, canAdmin } = await sitePage((await params).siteId);
  const [health, domains, releases, backups, conn, job] = await Promise.all([
    siteHealth(site.id), db.domain.findMany({ where: { siteId: site.id }, orderBy: { createdAt: "asc" } }), db.release.findMany({ where: { siteId: site.id }, orderBy: { number: "desc" }, take: 10 }),
    db.backup.findMany({ where: { siteId: site.id }, orderBy: { createdAt: "desc" }, take: 15, omit: { data: true } }), connections(s.workspace.id), db.job.findFirst({ where: { siteId: site.id, type: "site.publish" }, orderBy: { createdAt: "desc" } }),
  ]);
  const publishing = job?.status === "QUEUED" || job?.status === "RUNNING";
  const primary = domains.find((d) => d.isPrimary && d.status === "VERIFIED");
  const live = releases.find((r) => r.id === site.liveReleaseId);
  const url = primary ? `https://${primary.host}` : live?.target === "VERCEL" && live.url ? live.url : siteOrigin(site.slug);
  const canDomain = site.target === "VERCEL" ? conn.vercel : !!(env.platformVercelProjectId || env.platformIp);
  return (
    <div className="grid gap-6">
      <AutoRefresh active={publishing} seconds={3} />
      <Card>
        <CardHeader title={site.liveReleaseId ? "Web publicada" : "Publicar la web"} description={live ? `Versión ${live.number}, ${formatDate(live.createdAt, true)}` : "La primera publicación incluye los artículos aprobados."}>
          {canEdit && <Button asChild variant="outline"><a href={`/api/sites/${site.id}/export?type=zip`}>Descargar ZIP</a></Button>}
          {canEdit && <ActionButton disabled={publishing || health.blockers.length > 0} action={publishNow.bind(null, { siteId: site.id })} success="Publicación en marcha">{publishing ? "Publicando" : site.liveReleaseId ? "Publicar cambios" : "Publicar"}</ActionButton>}
        </CardHeader>
        <CardBody className="grid gap-4">
          {live && <p>Dirección: <a href={url} target="_blank" rel="noopener" className="text-info hover:underline">{url}</a></p>}
          {job?.status === "FAILED" && <Notice tone="bad"><p>La última publicación falló: {job.lastError}</p></Notice>}
          {health.blockers.length > 0 && <Checklist items={health.blockers} siteId={site.id} />}
        </CardBody>
      </Card>
      <Card><CardHeader title="Dónde se aloja" /><CardBody><TargetForm siteId={site.id} target={site.target} vercel={conn.vercel} disabled={!canAdmin || domains.length > 0} />{domains.length > 0 && <p className="mt-3 text-[13px] text-muted-foreground">Para cambiarlo, retira antes los dominios.</p>}</CardBody></Card>
      <Card>
        <CardHeader title="Dominios" description="El certificado HTTPS se emite solo cuando el DNS apunta bien. Los cambios de DNS pueden tardar unas horas." />
        <CardBody className="grid gap-5">
          {domains.map((d) => (
            <div key={d.id} className="grid gap-3 border-b pb-5">
              <div className="flex flex-wrap items-center justify-between gap-3"><p className="flex flex-wrap items-center gap-2"><b className="font-semibold">{d.host}</b><StatusBadge status={d.status} labels={DOMAIN} />{d.isPrimary && <Badge>Principal</Badge>}</p>
                {canEdit && <div className="flex gap-2">{d.status !== "VERIFIED" && <ActionButton size="sm" variant="outline" action={verifyDomain.bind(null, { siteId: site.id, domainId: d.id })} success="Comprobado">Comprobar</ActionButton>}{canAdmin && d.status === "VERIFIED" && !d.isPrimary && <ActionButton size="sm" variant="outline" action={makePrimary.bind(null, { siteId: site.id, domainId: d.id })} success="Dominio principal cambiado">Hacer principal</ActionButton>}{canAdmin && <ActionButton size="sm" variant="ghost" action={deleteDomain.bind(null, { siteId: site.id, domainId: d.id })} confirm={{ title: `Retirar ${d.host}`, text: "La web dejará de verse en este dominio.", label: "Retirar" }}>Retirar</ActionButton>}</div>}</div>
              {d.lastError && <p className="text-bad">{d.lastError}</p>}
              {d.status !== "VERIFIED" && (d.dnsRecords as { type: string; name: string; value: string }[]).length > 0 && <div className="overflow-x-auto rounded-md border"><table className="w-full text-[13px]"><caption className="p-3 text-left text-muted-foreground">Crea estos registros donde compraste el dominio:</caption><thead><tr><Th>Tipo</Th><Th>Nombre</Th><Th>Valor</Th></tr></thead><tbody className="font-mono">{(d.dnsRecords as { type: string; name: string; value: string }[]).map((r) => <tr key={r.type + r.name + r.value}><Td>{r.type}</Td><Td>{r.name}</Td><Td className="break-all">{r.value}</Td></tr>)}</tbody></table></div>}
            </div>
          ))}
          {canAdmin && (canDomain ? <DomainForm siteId={site.id} /> : <p className="text-muted-foreground">{site.target === "VERCEL" ? "Conecta Vercel en Integraciones para añadir dominios." : "El servidor todavía no tiene configurado cómo recibir dominios propios. En README.md, apartado Dominios, están los pasos. También puedes alojar esta web en Vercel."}</p>)}
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Versiones" description="Cada publicación guarda una copia completa. Puedes volver a una anterior." />
        {!releases.length ? <Empty title="Todavía no se ha publicado" /> : <Table className="mt-3"><thead><tr><Th>Versión</Th><Th>Motivo</Th><Th>Estado</Th><Th className="text-right">Artículos</Th><Th>Fecha</Th><Th><span className="sr-only">Acciones</span></Th></tr></thead><tbody>{releases.map((r) => <Tr key={r.id}><Td className="tabular">{r.number}</Td><Td className="max-w-sm"><p>{r.reason}</p>{r.error && <p className="text-[13px] text-bad">{r.error}</p>}</Td><Td><StatusBadge status={r.status} labels={RELEASE} /></Td><Td className="tabular text-right">{r.articleCount}</Td><Td className="whitespace-nowrap text-muted-foreground">{formatDate(r.createdAt, true)}</Td><Td className="text-right">{canAdmin && r.status === "SUPERSEDED" && r.target === site.target && <ActionButton size="sm" variant="outline" action={rollbackRelease.bind(null, { siteId: site.id, releaseId: r.id })} success="Versión recuperada" confirm={{ title: `Volver a la versión ${r.number}`, text: "Cambia lo que se ve en internet. Los borradores del panel no cambian.", label: "Volver" }}>Volver a esta</ActionButton>}</Td></Tr>)}</tbody></Table>}
      </Card>
      <Card>
        <CardHeader title="Copias de seguridad" description="Contenido, diseño, imágenes y configuración. Se crea una al día y se guardan las siete últimas.">{canEdit && <><Button asChild size="sm" variant="outline"><a href={`/api/sites/${site.id}/export?type=backup`}>Descargar</a></Button><ActionButton size="sm" variant="outline" action={backupNow.bind(null, { siteId: site.id })} success="Copia creada">Crear copia</ActionButton></>}</CardHeader>
        {!backups.length ? <Empty title="Sin copias todavía" /> : <Table className="mt-3"><thead><tr><Th>Fecha</Th><Th>Tipo</Th><Th className="text-right">Tamaño</Th><Th><span className="sr-only">Acciones</span></Th></tr></thead><tbody>{backups.map((b) => <Tr key={b.id}><Td>{formatDate(b.createdAt, true)}</Td><Td>{KIND[b.kind] ?? b.kind}</Td><Td className="tabular text-right">{formatNumber(Math.ceil(b.sizeBytes / 1024))} KB</Td><Td><div className="flex justify-end gap-2">{canEdit && <Button asChild size="sm" variant="ghost"><a href={`/api/sites/${site.id}/export?type=backup&id=${b.id}`}>Descargar</a></Button>}{canAdmin && <ActionButton size="sm" variant="outline" action={restoreBackup.bind(null, { siteId: site.id, backupId: b.id })} success="Copia restaurada" confirm={{ title: "Restaurar esta copia", text: "Sustituye el contenido actual. Antes se guarda una copia de cómo está ahora.", label: "Restaurar" }}>Restaurar</ActionButton>}</div></Td></Tr>)}</tbody></Table>}
      </Card>
    </div>
  );
}
