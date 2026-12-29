import { markMessages } from "@/actions/sites";
import { ActionButton } from "@/components/action-button";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, Empty } from "@/components/ui/card";
import { formatDate } from "@/lib/utils";
import { db } from "@/server/db";
import { sitePage, type SiteParams } from "@/server/site-page";

export default async function Page({ params }: SiteParams) {
  const { site, canEdit } = await sitePage((await params).siteId);
  const list = await db.contactMessage.findMany({ where: { siteId: site.id }, orderBy: { createdAt: "desc" }, take: 200 });
  if (!list.length) return <Card><Empty title="Sin mensajes"><p>Aquí llegan los envíos del formulario de contacto de la web.</p></Empty></Card>;
  return (
    <ul className="grid gap-4">{list.map((m) => (
      <li key={m.id}><Card><CardBody className="grid gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2"><p><b className="font-semibold">{m.name}</b> <a href={`mailto:${m.email}`} className="text-info hover:underline">{m.email}</a> {!m.readAt && <Badge tone="info">Nuevo</Badge>}</p><span className="text-[13px] text-muted-foreground">{formatDate(m.createdAt, true)}</span></div>
        <p className="whitespace-pre-wrap break-words">{m.message}</p>
        {canEdit && <div className="flex gap-2">{!m.readAt && <ActionButton size="sm" variant="outline" action={markMessages.bind(null, { siteId: site.id, id: m.id, remove: false })}>Marcar como leído</ActionButton>}<ActionButton size="sm" variant="ghost" action={markMessages.bind(null, { siteId: site.id, id: m.id, remove: true })} confirm={{ title: "Borrar mensaje", text: "No se puede deshacer.", label: "Borrar" }}>Borrar</ActionButton></div>}
      </CardBody></Card></li>
    ))}</ul>
  );
}
