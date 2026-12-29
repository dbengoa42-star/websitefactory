import type { Metadata } from "next";
import Link from "next/link";
import { ImportBackup } from "@/components/import-backup";
import { StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, Empty, PageHeader } from "@/components/ui/card";
import { ADSENSE_STATUS, COUNTRIES, LANGUAGES, SITE_STATUS, type Language } from "@/lib/options";
import { brandSchema, readJson, themeSchema } from "@/lib/site-config";
import { formatDate } from "@/lib/utils";
import { hasRole, requireSession } from "@/server/auth";
import { db } from "@/server/db";
import { logoSymbol } from "@/server/render/logo";

export const metadata: Metadata = { title: "Webs" };
export default async function Page() {
  const s = await requireSession();
  const sites = await db.site.findMany({ where: { workspaceId: s.workspace.id }, orderBy: { updatedAt: "desc" }, include: { domains: { where: { isPrimary: true } }, _count: { select: { articles: { where: { status: "PUBLISHED" } } } }, articles: { where: { status: "IN_REVIEW" }, select: { id: true } } } });
  return (
    <>
      <PageHeader title="Webs" description="Cada web tiene su dominio, su identidad, su calendario y su configuración de anuncios.">
        {hasRole(s.role, "ADMIN") && <ImportBackup />}
        <Button asChild><Link href="/sites/new">Crear web</Link></Button>
      </PageHeader>
      {!sites.length ? <Card><Empty title="Aquí aparecerán tus webs"><Button asChild><Link href="/sites/new">Crear la primera</Link></Button></Empty></Card> : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {sites.map((x) => (
            <li key={x.id}>
              <Link href={`/sites/${x.id}`} className="grid h-full content-between gap-5 rounded-lg border bg-card p-5 transition-colors hover:border-foreground/30">
                <div className="flex items-start gap-3">
                  <span aria-hidden className="shrink-0" dangerouslySetInnerHTML={{ __html: logoSymbol(readJson(brandSchema, x.brand, {}), readJson(themeSchema, x.theme, {}), x.name, 40) }} />
                  <div className="min-w-0"><h2 className="truncate font-semibold">{x.name}</h2><p className="truncate text-[13px] text-muted-foreground">{x.domains[0]?.host ?? x.niche}</p></div>
                </div>
                <div className="grid gap-3">
                  <div className="flex flex-wrap gap-1.5"><StatusBadge status={x.status} labels={SITE_STATUS} />{x.status === "PUBLISHED" && <StatusBadge status={x.adsenseStatus} labels={{ ...ADSENSE_STATUS, NOT_REQUESTED: "AdSense sin solicitar" }} />}</div>
                  <p className="text-[13px] text-muted-foreground">{x._count.articles} publicados{x.articles.length ? `, ${x.articles.length} por revisar` : ""}. {LANGUAGES[x.language as Language]}, {COUNTRIES[x.country]?.label}. {formatDate(x.updatedAt)}</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
