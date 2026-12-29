import { ExternalLink } from "lucide-react";
import type { Metadata } from "next";
import { SiteTabs } from "@/components/site-tabs";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SITE_STATUS } from "@/lib/options";
import { brandSchema, readJson, themeSchema } from "@/lib/site-config";
import { db } from "@/server/db";
import { siteOrigin } from "@/server/env";
import { previewBase } from "@/server/preview";
import { logoSymbol } from "@/server/render/logo";
import { sitePage, type SiteParams } from "@/server/site-page";

export async function generateMetadata({ params }: SiteParams): Promise<Metadata> {
  return { title: (await sitePage((await params).siteId)).site.name };
}
export default async function Layout({ children, params }: SiteParams & { children: React.ReactNode }) {
  const { site } = await sitePage((await params).siteId);
  const [unread, review, primary, release] = await Promise.all([
    db.contactMessage.count({ where: { siteId: site.id, readAt: null } }), db.article.count({ where: { siteId: site.id, status: "IN_REVIEW" } }),
    db.domain.findFirst({ where: { siteId: site.id, isPrimary: true, status: "VERIFIED" } }), site.liveReleaseId ? db.release.findUnique({ where: { id: site.liveReleaseId }, select: { url: true, target: true } }) : null,
  ]);
  const live = primary ? `https://${primary.host}` : release?.target === "VERCEL" && release.url ? release.url : siteOrigin(site.slug);
  return (
    <>
      <header className="mb-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <span aria-hidden className="shrink-0" dangerouslySetInnerHTML={{ __html: logoSymbol(readJson(brandSchema, site.brand, {}), readJson(themeSchema, site.theme, {}), site.name, 40) }} />
          <div className="min-w-0"><h1 className="truncate text-xl font-semibold">{site.name}</h1><p className="truncate text-[13px] text-muted-foreground">{site.niche}</p></div>
          <StatusBadge status={site.status} labels={SITE_STATUS} />
        </div>
        <div className="flex gap-2">
          <Button asChild variant="outline"><a href={previewBase(site.id)} target="_blank" rel="noopener">Vista previa</a></Button>
          {site.status === "PUBLISHED" && <Button asChild variant="outline"><a href={live} target="_blank" rel="noopener">Ver web<ExternalLink /></a></Button>}
        </div>
      </header>
      <SiteTabs siteId={site.id} unread={unread} review={review} />
      {children}
    </>
  );
}
