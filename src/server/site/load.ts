import "server-only";
import { brandSchema, faqSchema, footerSchema, legalSchema, navSchema, readJson, seoSchema, sourcesSchema, themeSchema } from "@/lib/site-config";
import { db } from "../db";
import type { ImageData, SiteData } from "../render/types";
import type { Variant } from "./assets";

/** Carga una web completa en el formato del generador. `includeArticleId` añade un borrador para previsualizarlo. */
export async function loadSiteData(siteId: string, opts: { includeDrafts?: boolean; includeArticleId?: string } = {}): Promise<SiteData> {
  const s = await db.site.findUniqueOrThrow({
    where: { id: siteId },
    include: {
      categories: { orderBy: { position: "asc" } }, pages: true, adSlots: true, redirects: true, assets: { select: { id: true, variants: true, alt: true, attribution: true, license: true, sourceUrl: true, origin: true } },
      articles: {
        where: opts.includeDrafts ? { contentHtml: { not: "" }, status: { not: "ARCHIVED" } } : { OR: [{ status: "PUBLISHED" }, ...(opts.includeArticleId ? [{ id: opts.includeArticleId }] : [])] },
        include: { category: { select: { slug: true } } },
      },
    },
  });
  const images = new Map<string, ImageData>();
  for (const a of s.assets) {
    const v = a.variants as Variant[];
    if (v.length) images.set(a.id, { id: a.id, widths: v.map((x) => ({ w: x.w, h: x.h })), alt: a.alt, attribution: a.attribution, license: a.license, sourceUrl: a.sourceUrl, ai: a.origin === "AI" });
  }
  return {
    id: s.id, name: s.name, tagline: s.tagline, description: s.description, language: s.language, country: s.country,
    theme: readJson(themeSchema, s.theme, {}), brand: readJson(brandSchema, s.brand, {}), nav: readJson(navSchema, s.nav, []), footer: readJson(footerSchema, s.footer, {}), seo: readJson(seoSchema, s.seo, {}), legal: readJson(legalSchema, s.legal, {}),
    categories: s.categories, pages: s.pages, images, slots: s.adSlots, redirects: s.redirects.map((r) => ({ from: r.fromPath, to: r.toPath })),
    articles: s.articles.map((a) => ({
      id: a.id, title: a.title, slug: a.slug, excerpt: a.excerpt, contentHtml: a.contentHtml, metaTitle: a.metaTitle, metaDescription: a.metaDescription,
      faq: readJson(faqSchema, a.faq, []), sources: readJson(sourcesSchema, a.sources, []), categorySlug: a.category?.slug ?? null, image: a.featuredAssetId ? (images.get(a.featuredAssetId) ?? null) : null,
      imageAlt: a.featuredAlt, authorName: a.authorName, publishedAt: a.publishedAt ?? a.createdAt, updatedAt: a.contentUpdatedAt ?? a.publishedAt ?? a.createdAt, keywords: [a.primaryKeyword, ...a.secondaryKeywords],
    })),
    publisherId: s.publisherId, adsEnabled: s.adsEnabled, autoAds: s.autoAds, consentMode: s.consentMode, adsTxtExtra: s.adsTxtExtra, gaMeasurementId: s.gaMeasurementId,
  };
}
