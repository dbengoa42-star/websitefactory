import { DesignEditor } from "@/components/design-editor";
import { NavEditor } from "@/components/nav-editor";
import { brandSchema, footerSchema, navSchema, readJson, themeSchema } from "@/lib/site-config";
import { previewBase } from "@/server/preview";
import { sitePage, type SiteParams } from "@/server/site-page";

export default async function Page({ params }: SiteParams) {
  const { site, canEdit } = await sitePage((await params).siteId);
  return (
    <div className="grid gap-6">
      <DesignEditor siteId={site.id} disabled={!canEdit} preview={previewBase(site.id)} version={+site.updatedAt} initial={{ theme: readJson(themeSchema, site.theme, {}), brand: readJson(brandSchema, site.brand, {}) }} />
      <NavEditor siteId={site.id} disabled={!canEdit} initial={{ nav: readJson(navSchema, site.nav, []), footer: readJson(footerSchema, site.footer, {}) }} />
    </div>
  );
}
