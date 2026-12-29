import "server-only";
import type { Site } from "@/generated/prisma/client";
import type { VisualStyle } from "@/lib/options";
import { brandSchema, legalSchema, readJson, themeSchema, type Link, type Theme } from "@/lib/site-config";
import { ensureContrast, luminance } from "@/lib/color";
import { slugify } from "@/lib/utils";
import { db } from "../db";
import { siteUI } from "./i18n";
import { legalDocs } from "./legal";

const PRESETS: Record<VisualStyle, Partial<Theme>> = {
  editorial: { primary: "#1d3b53", accent: "#c8553d", background: "#fffdf9", surface: "#f5f1e9", text: "#1c1b19", headingFont: "source-serif-4", bodyFont: "source-serif-4", radius: 4, layout: "magazine" },
  minimal: { primary: "#18181b", accent: "#2563eb", background: "#ffffff", surface: "#f6f6f7", text: "#18181b", headingFont: "inter", bodyFont: "inter", radius: 8, layout: "list" },
  tecnico: { primary: "#0b5cad", accent: "#00a37a", background: "#ffffff", surface: "#f0f4f8", text: "#101820", headingFont: "space-grotesk", bodyFont: "inter", radius: 6, layout: "grid" },
  calido: { primary: "#8a4b2a", accent: "#4f7d5a", background: "#fffaf4", surface: "#f8eee1", text: "#2b211b", headingFont: "fraunces", bodyFont: "nunito-sans", radius: 16, layout: "magazine" },
  audaz: { primary: "#d6293e", accent: "#ffc400", background: "#ffffff", surface: "#f4f4f2", text: "#111111", headingFont: "manrope", bodyFont: "manrope", radius: 0, layout: "grid" },
};

/** Garantiza fondo claro y contraste legible, venga la paleta de donde venga. */
export function normalizeTheme(t: Theme): Theme {
  const background = luminance(t.background) < 0.75 ? "#ffffff" : t.background;
  const surface = luminance(t.surface) < 0.65 ? "#f5f5f5" : t.surface;
  return { ...t, background, surface, text: ensureContrast(t.text, surface, 10), primary: ensureContrast(t.primary, background, 3) };
}

export async function uniqueSlug(name: string) {
  const base = slugify(name).slice(0, 40) || "web";
  for (let i = 1; ; i++) {
    const slug = i === 1 ? base : `${base}-${i}`;
    if (!(await db.site.findUnique({ where: { slug }, select: { id: true } }))) return slug;
  }
}

export type NewSite = { name: string; niche: string; language: string; country: string; audience: string; siteType: string; visualStyle: string; imageMode?: string; monetizationGoal: string };

/** Crea una web válida desde el primer momento, con o sin IA. */
export async function createSite(workspaceId: string, input: NewSite): Promise<Site> {
  const ui = siteUI(input.language);
  const legal = legalSchema.parse({});
  const docs = legalDocs(input.language, { siteName: input.name, legal, ads: true, analytics: true, googleCmp: true });
  const theme = normalizeTheme(themeSchema.parse(PRESETS[input.visualStyle as VisualStyle] ?? {}));
  return db.site.create({
    data: {
      ...input, workspaceId, slug: await uniqueSlug(input.name), theme, legal,
      brand: brandSchema.parse({ monogram: input.name.trim().charAt(0).toUpperCase() }),
      nav: [{ label: ui.home, href: "/" }, { label: ui.about, href: `/${ui.slugs.about}` }, { label: ui.contact, href: `/${ui.slugs.contact}` }],
      footer: {}, seo: {},
      pages: {
        create: [
          { type: "HOME", title: ui.home, slug: "" },
          { type: "ABOUT", title: ui.about, slug: ui.slugs.about },
          { type: "CONTACT", title: ui.contact, slug: ui.slugs.contact },
          ...(["PRIVACY", "COOKIES", "LEGAL"] as const).map((type) => ({ type, title: docs[type].title, slug: docs[type].slug, contentHtml: docs[type].html })),
        ],
      },
      adSlots: { create: (["BELOW_TITLE", "IN_CONTENT", "BETWEEN_SECTIONS", "SIDEBAR", "END"] as const).map((placement) => ({ placement, enabled: placement !== "BELOW_TITLE", device: placement === "SIDEBAR" ? ("DESKTOP" as const) : ("ALL" as const) })) },
    },
  });
}

/** Menú: portada, categorías y páginas informativas. */
export async function rebuildNav(siteId: string) {
  const s = await db.site.findUniqueOrThrow({ where: { id: siteId }, include: { categories: { orderBy: { position: "asc" } }, pages: true } });
  const ui = siteUI(s.language);
  const page = (t: string) => s.pages.find((p) => p.type === t);
  const nav: Link[] = [{ label: ui.home, href: "/" }, ...s.categories.slice(0, 6).map((c) => ({ label: c.name, href: `/c/${c.slug}` }))];
  for (const t of ["ABOUT", "CONTACT"]) { const p = page(t); if (p) nav.push({ label: p.title, href: `/${p.slug}` }); }
  await db.site.update({ where: { id: siteId }, data: { nav } });
}

/** Rutas ocupadas o reservadas de una web, para no repetir direcciones. */
export async function slugTaken(siteId: string, slug: string, except?: { articleId?: string; pageId?: string }) {
  if (!slug || ["c", "media", "fonts", "404", "sitemap.xml", "robots.txt", "ads.txt", "feed.xml", "logo.svg", "index"].includes(slug)) return true;
  const [a, p] = await Promise.all([
    db.article.findFirst({ where: { siteId, slug, id: { not: except?.articleId } }, select: { id: true } }),
    db.page.findFirst({ where: { siteId, slug, id: { not: except?.pageId } }, select: { id: true } }),
  ]);
  return !!(a || p);
}
export async function freeSlug(siteId: string, title: string) {
  const base = slugify(title) || "articulo";
  for (let i = 1; ; i++) {
    const s = i === 1 ? base : `${base}-${i}`;
    if (!(await slugTaken(siteId, s))) return s;
  }
}

/** Regenera los textos legales con los datos del titular. Obliga a revisarlos de nuevo. */
export async function rebuildLegal(siteId: string) {
  const s = await db.site.findUniqueOrThrow({ where: { id: siteId }, include: { pages: true } });
  const docs = legalDocs(s.language, { siteName: s.name, legal: readJson(legalSchema, s.legal, {}), ads: true, analytics: true, googleCmp: s.consentMode === "GOOGLE_CMP" });
  await db.$transaction([
    ...(["PRIVACY", "COOKIES", "LEGAL"] as const).flatMap((t) => s.pages.filter((p) => p.type === t).map((p) => db.page.update({ where: { id: p.id }, data: { contentHtml: docs[t].html } }))),
    db.site.update({ where: { id: siteId }, data: { legalReviewedAt: null } }),
  ]);
}
