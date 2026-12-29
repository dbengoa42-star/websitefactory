import { BasicsForm, DeleteSite, OnlineButton } from "@/components/site-forms";
import { Card, CardBody, CardHeader } from "@/components/ui/card";
import { env } from "@/server/env";
import { connections } from "@/server/integrations/credentials";
import { sitePage, type SiteParams } from "@/server/site-page";

export default async function Page({ params }: SiteParams) {
  const { s, site: x, canEdit, canAdmin, isOwner } = await sitePage((await params).siteId);
  const { imageAi } = await connections(s.workspace.id);
  return (
    <div className="grid gap-6">
      <Card><CardHeader title="Datos de la web" /><CardBody><BasicsForm siteId={x.id} disabled={!canEdit} baseDomain={env.sitesBaseDomain} imageAi={imageAi} initial={{ imageMode: x.imageMode, name: x.name, tagline: x.tagline, description: x.description, niche: x.niche, audience: x.audience, monetizationGoal: x.monetizationGoal, country: x.country, slug: x.slug }} /></CardBody></Card>
      {canAdmin && x.status !== "BUILDING" && x.target === "PLATFORM" && <Card><CardHeader title="Visibilidad"><OnlineButton siteId={x.id} online={x.status === "PUBLISHED"} /></CardHeader><CardBody><p className="text-muted-foreground">{x.status === "PUBLISHED" ? "La web está publicada." : "La web no se ve en internet."}</p></CardBody></Card>}
      {isOwner && <Card><CardHeader title="Borrar la web" description="Elimina la web y todo su contenido."><DeleteSite siteId={x.id} name={x.name} /></CardHeader><CardBody /></Card>}
    </div>
  );
}
