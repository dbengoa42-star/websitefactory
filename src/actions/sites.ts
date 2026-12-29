"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { COUNTRIES, IMAGE_MODES, LANGUAGES, SITE_TYPES, VISUAL_STYLES } from "@/lib/options";
import { brandSchema, footerSchema, hex, legalSchema, navSchema, PUBLISHER_ID, readJson, seoSchema, themeSchema } from "@/lib/site-config";
import { slugify } from "@/lib/utils";
import { action } from "@/server/action";
import { getSiteFor, type Ctx } from "@/server/auth";
import { db } from "@/server/db";
import { UserError } from "@/server/errors";
import { log } from "@/server/log";
import { moveUrl, pokeWorkflow } from "@/server/site/articles";
import { createSite, normalizeTheme, rebuildLegal, rebuildNav, slugTaken, uniqueSlug } from "@/server/site/create";
import { PENDING } from "@/server/site/legal";
import { nicheReportSchema } from "@/server/ai/schemas";
import { importKeywords } from "@/server/site/research";
import { cleanHtml } from "@/server/site/sanitize";
import { startWorkflow } from "@/server/site/workflow";
import { createBackup, importAsNewSite, parseBackup } from "@/server/site/backup";
import { Vercel, vercelProject } from "@/server/integrations/vercel";

const keyOf = <T extends object>(o: T, msg: string) => z.string().refine((k) => k in o, msg);
const siteId = z.string().min(1);
const refresh = (id: string) => revalidatePath(`/sites/${id}`, "layout");
const audit = (ctx: Ctx, id: string, act: string, detail?: Record<string, unknown>) => log({ action: act, workspaceId: ctx.workspace.id, userId: ctx.user.id, siteId: id, detail });

export const generateSite = action(
  "EDITOR",
  z.object({
    name: z.string().trim().min(2, "Escribe un nombre").max(80), niche: z.string().trim().min(3, "Describe el nicho").max(300),
    language: keyOf(LANGUAGES, "Idioma no disponible"), country: keyOf(COUNTRIES, "País no disponible"), audience: z.string().trim().max(300).default(""),
    siteType: keyOf(SITE_TYPES, "Tipo no disponible"), visualStyle: keyOf(VISUAL_STYLES, "Estilo no disponible"), imageMode: keyOf(IMAGE_MODES, "Tipo de imagen no disponible").default("free"), monetizationGoal: z.string().trim().max(300).default(""),
    domain: z.string().trim().toLowerCase().max(253).default(""), articleCount: z.coerce.number().int().min(1).max(30).default(5), auto: z.boolean(), researchId: z.string().optional(),
  }),
  async ({ domain, articleCount, auto, researchId, ...d }, ctx) => {
    const research = researchId ? await db.research.findFirst({ where: { id: researchId, workspaceId: ctx.workspace.id, status: "COMPLETED" } }) : null;
    const site = await createSite(ctx.workspace.id, d);
    await audit(ctx, site.id, "site.created", { name: d.name, auto });
    const report = research?.report ? nicheReportSchema.safeParse(research.report).data : undefined;
    if (report) await importKeywords(site.id, report);
    let warning: string | null = null;
    const attempt = async (fn: () => Promise<unknown>) => {
      try { await fn(); } catch (e) { if (!(e instanceof UserError)) throw e; warning = [warning, e.message].filter(Boolean).join(" "); }
    };
    if (domain) {
      const { addDomain } = await import("@/server/site/domains");
      const { HOSTNAME } = await import("@/lib/site-config");
      await attempt(async () => { if (!HOSTNAME.test(domain)) throw new UserError("El dominio no es válido; añádelo en Publicación."); await addDomain(site, domain); });
    }
    if (auto) await attempt(() => startWorkflow(site, articleCount, research?.id));
    return { id: site.id, warning };
  },
);

export const updateBasics = action(
  "EDITOR",
  z.object({ siteId, name: z.string().trim().min(2).max(80), tagline: z.string().trim().max(160), description: z.string().trim().max(200), niche: z.string().trim().min(3).max(300), audience: z.string().trim().max(300), monetizationGoal: z.string().trim().max(300), country: keyOf(COUNTRIES, "País no disponible"), imageMode: keyOf(IMAGE_MODES, "Tipo de imagen no disponible"), slug: z.string().trim().max(40) }),
  async ({ siteId: id, slug, ...d }, ctx) => {
    const s = await getSiteFor(ctx, id);
    const clean = slugify(slug).slice(0, 40);
    const next = clean && clean !== s.slug ? await uniqueSlug(clean) : s.slug;
    if (clean && next !== s.slug && next !== clean) throw new UserError("Esa dirección ya está en uso.");
    await db.site.update({ where: { id }, data: { ...d, slug: next } });
    refresh(id);
  },
);

export const updateDesign = action("EDITOR", z.object({ siteId, theme: themeSchema.extend({ primary: hex, accent: hex, background: hex, surface: hex, text: hex }), brand: brandSchema }), async (d, ctx) => {
  await getSiteFor(ctx, d.siteId);
  const theme = normalizeTheme(d.theme);
  await db.site.update({ where: { id: d.siteId }, data: { theme, brand: d.brand } });
  refresh(d.siteId);
  return { adjusted: JSON.stringify(theme) !== JSON.stringify(d.theme) };
});

export const updateNavigation = action("EDITOR", z.object({ siteId, nav: navSchema, footer: footerSchema }), async (d, ctx) => {
  await getSiteFor(ctx, d.siteId);
  await db.site.update({ where: { id: d.siteId }, data: { nav: d.nav, footer: d.footer } });
  refresh(d.siteId);
});

export const saveCategory = action("EDITOR", z.object({ siteId, id: z.string().optional(), name: z.string().trim().min(2, "Escribe un nombre").max(80), slug: z.string().trim().max(80).default(""), description: z.string().trim().max(300).default("") }), async (d, ctx) => {
  await getSiteFor(ctx, d.siteId);
  const slug = slugify(d.slug || d.name);
  if (!slug) throw new UserError("La dirección no es válida.");
  if (await db.category.findFirst({ where: { siteId: d.siteId, slug, id: { not: d.id } } })) throw new UserError("Ya hay una categoría con esa dirección.");
  if (d.id) {
    const c = await db.category.findFirst({ where: { id: d.id, siteId: d.siteId } });
    if (!c) throw new UserError("Categoría no encontrada.");
    await db.category.update({ where: { id: c.id }, data: { name: d.name, slug, description: d.description } });
    await moveUrl(d.siteId, `/c/${c.slug}`, `/c/${slug}`);
  } else await db.category.create({ data: { siteId: d.siteId, name: d.name, slug, description: d.description, position: await db.category.count({ where: { siteId: d.siteId } }) } });
  await rebuildNav(d.siteId);
  refresh(d.siteId);
});

export const deleteCategory = action("EDITOR", z.object({ siteId, id: z.string() }), async (d, ctx) => {
  await getSiteFor(ctx, d.siteId);
  await db.category.deleteMany({ where: { id: d.id, siteId: d.siteId } });
  await rebuildNav(d.siteId);
  refresh(d.siteId);
});

const LEGAL = ["PRIVACY", "COOKIES", "LEGAL"];

export const savePage = action(
  "EDITOR",
  z.object({ siteId, id: z.string().optional(), title: z.string().trim().min(1, "Escribe un título").max(150), slug: z.string().trim().max(80).default(""), contentHtml: z.string().max(300_000), metaTitle: z.string().trim().max(120).default(""), metaDescription: z.string().trim().max(300).default("") }),
  async ({ siteId: id, id: pageId, ...d }, ctx) => {
    const site = await getSiteFor(ctx, id);
    const old = pageId ? await db.page.findFirst({ where: { id: pageId, siteId: id } }) : null;
    if (pageId && !old) throw new UserError("Página no encontrada.");
    const slug = old?.type === "HOME" ? "" : slugify(d.slug || d.title);
    if (old?.type !== "HOME" && (await slugTaken(id, slug, { pageId }))) throw new UserError("Esa dirección ya está en uso.");
    const data = { ...d, slug, contentHtml: cleanHtml(d.contentHtml) };
    const page = old ? await db.page.update({ where: { id: old.id }, data }) : await db.page.create({ data: { ...data, siteId: id, type: "CUSTOM" } });
    if (old && old.slug !== slug) {
      if (site.status !== "BUILDING") await moveUrl(id, `/${old.slug}`, `/${slug}`);
      const nav = readJson(navSchema, site.nav, []).map((l) => (l.href === `/${old.slug}` ? { ...l, href: `/${slug}` } : l));
      await db.site.update({ where: { id }, data: { nav } });
    }
    if (old && LEGAL.includes(old.type) && old.contentHtml !== data.contentHtml) await db.site.update({ where: { id }, data: { legalReviewedAt: null } });
    refresh(id);
    return { id: page.id };
  },
);

export const deletePage = action("EDITOR", z.object({ siteId, id: z.string() }), async (d, ctx) => {
  await getSiteFor(ctx, d.siteId);
  const r = await db.page.deleteMany({ where: { id: d.id, siteId: d.siteId, type: "CUSTOM" } });
  if (!r.count) throw new UserError("Esta página es necesaria y no se puede borrar.");
  refresh(d.siteId);
});

export const saveLegal = action("ADMIN", z.object({ siteId, legal: legalSchema, regenerate: z.boolean() }), async (d, ctx) => {
  await getSiteFor(ctx, d.siteId);
  await db.site.update({ where: { id: d.siteId }, data: { legal: d.legal } });
  if (d.regenerate) await rebuildLegal(d.siteId);
  refresh(d.siteId);
});

export const confirmLegal = action("ADMIN", z.object({ siteId }), async (d, ctx) => {
  await getSiteFor(ctx, d.siteId);
  if (await db.page.count({ where: { siteId: d.siteId, contentHtml: { contains: PENDING } } })) throw new UserError("Quedan campos pendientes en los textos legales.");
  await db.site.update({ where: { id: d.siteId }, data: { legalReviewedAt: new Date() } });
  await audit(ctx, d.siteId, "legal.reviewed");
  await pokeWorkflow(d.siteId);
  refresh(d.siteId);
});

export const saveSeo = action(
  "EDITOR",
  z.object({ siteId, seo: seoSchema, gaMeasurementId: z.string().trim().toUpperCase().regex(/^(G-[A-Z0-9]{4,20})?$/, "Formato G-XXXXXXX"), ga4PropertyId: z.string().trim().regex(/^\d{0,15}$/, "Solo números"), gscProperty: z.string().trim().max(300) }),
  async (d, ctx) => {
    await getSiteFor(ctx, d.siteId);
    await db.site.update({ where: { id: d.siteId }, data: { seo: d.seo, gaMeasurementId: d.gaMeasurementId || null, ga4PropertyId: d.ga4PropertyId || null, gscProperty: d.gscProperty || null } });
    refresh(d.siteId);
  },
);

const pathRe = /^\/[\w\-./%~]*$/;
export const addRedirect = action("EDITOR", z.object({ siteId, fromPath: z.string().trim().max(300).regex(pathRe, "Ruta que empiece por /"), toPath: z.union([z.string().trim().max(500).regex(pathRe), z.url({ protocol: /^https$/, error: "Destino: una ruta o una URL https" })]) }), async (d, ctx) => {
  await getSiteFor(ctx, d.siteId);
  const from = d.fromPath.replace(/(.)\/+$/, "$1");
  if (from === "/" || from === d.toPath) throw new UserError("Esa redirección crearía un bucle.");
  const back = await db.redirect.findFirst({ where: { siteId: d.siteId, fromPath: d.toPath } });
  if (back) throw new UserError("El destino ya es una redirección. Apunta directamente a la página final.");
  await db.redirect.upsert({ where: { siteId_fromPath: { siteId: d.siteId, fromPath: from } }, create: { siteId: d.siteId, fromPath: from, toPath: d.toPath }, update: { toPath: d.toPath } });
  refresh(d.siteId);
});
export const deleteRedirect = action("EDITOR", z.object({ siteId, id: z.string() }), async (d, ctx) => {
  await getSiteFor(ctx, d.siteId);
  await db.redirect.deleteMany({ where: { id: d.id, siteId: d.siteId } });
  refresh(d.siteId);
});

export const saveAds = action(
  "ADMIN",
  z.object({
    siteId, publisherId: z.string().trim().refine((v) => !v || PUBLISHER_ID.test(v), "Formato pub- seguido de 16 cifras"), adsEnabled: z.boolean(), autoAds: z.boolean(), consentMode: z.enum(["GOOGLE_CMP", "BUILTIN"]),
    adsTxtExtra: z.string().trim().max(5000).refine((t) => t.split("\n").every((l) => !l.trim() || /^(#.*|[\w.-]+\s*,\s*[\w.-]+\s*,\s*(DIRECT|RESELLER)(\s*,\s*\w+)?)$/i.test(l.trim())), "Cada línea de ads.txt debe seguir el formato: dominio, id, DIRECT o RESELLER"),
    slots: z.array(z.object({ placement: z.enum(["BELOW_TITLE", "IN_CONTENT", "BETWEEN_SECTIONS", "SIDEBAR", "END"]), slotId: z.string().trim().regex(/^\d{0,20}$/, "El ID del bloque solo tiene números"), enabled: z.boolean(), device: z.enum(["ALL", "MOBILE", "DESKTOP"]) })),
  }),
  async ({ siteId: id, slots, publisherId, ...d }, ctx) => {
    await getSiteFor(ctx, id);
    if (d.adsEnabled && !publisherId) throw new UserError("Introduce tu Publisher ID antes de activar los anuncios.");
    const pub = publisherId ? PUBLISHER_ID.exec(publisherId)![1]! : null;
    await db.$transaction([
      db.site.update({ where: { id }, data: { ...d, publisherId: pub } }),
      ...slots.map(({ placement, ...s }) => db.adSlot.upsert({ where: { siteId_placement: { siteId: id, placement } }, create: { siteId: id, placement, ...s }, update: s })),
    ]);
    await audit(ctx, id, "ads.updated", { enabled: d.adsEnabled, autoAds: d.autoAds });
    refresh(id);
  },
);

export const setSiteOnline = action("ADMIN", z.object({ siteId, online: z.boolean() }), async (d, ctx) => {
  const s = await getSiteFor(ctx, d.siteId);
  if (s.target === "VERCEL") throw new UserError("En Vercel, pausa el proyecto desde su panel.");
  if (d.online && !s.liveReleaseId) throw new UserError("Publica la web primero.");
  await db.site.update({ where: { id: s.id }, data: { status: d.online ? "PUBLISHED" : "UNPUBLISHED" } });
  await audit(ctx, s.id, d.online ? "site.online" : "site.offline");
  refresh(s.id);
});

export const deleteSite = action("OWNER", z.object({ siteId, confirm: z.string() }), async (d, ctx) => {
  const s = await getSiteFor(ctx, d.siteId);
  if (d.confirm.trim() !== s.name) throw new UserError("El nombre no coincide.");
  const domains = await db.domain.findMany({ where: { siteId: s.id } });
  const project = s.target === "VERCEL" ? s.vercelProjectId : vercelProject();
  if (project && domains.length) {
    const v = await Vercel.for(ctx.workspace.id).catch(() => null);
    for (const x of domains) await v?.removeDomain(project, x.host).catch(() => {});
  }
  await db.job.deleteMany({ where: { siteId: s.id } });
  await db.site.delete({ where: { id: s.id } });
  await audit(ctx, s.id, "site.deleted", { name: s.name });
  revalidatePath("/", "layout");
});

export const backupNow = action("EDITOR", z.object({ siteId }), async (d, ctx) => {
  await getSiteFor(ctx, d.siteId);
  await createBackup(d.siteId, "manual");
  refresh(d.siteId);
});

export const restoreBackup = action("ADMIN", z.object({ siteId, backupId: z.string() }), async (d, ctx) => {
  await getSiteFor(ctx, d.siteId);
  const b = await db.backup.findFirst({ where: { id: d.backupId, siteId: d.siteId } });
  if (!b) throw new UserError("Copia no encontrada.");
  const parsed = parseBackup(b.data);
  await createBackup(d.siteId, "pre-restore");
  const { restoreInPlace } = await import("@/server/site/backup");
  await restoreInPlace(d.siteId, parsed);
  await audit(ctx, d.siteId, "backup.restored", { backupId: b.id });
  refresh(d.siteId);
});

export const importBackup = action("ADMIN", z.object({ file: z.instanceof(File) }), async ({ file }, ctx) => {
  if (file.size > 100e6) throw new UserError("El archivo es demasiado grande.");
  const s = await importAsNewSite(ctx.workspace.id, parseBackup(new Uint8Array(await file.arrayBuffer())));
  await audit(ctx, s.id, "backup.imported");
  revalidatePath("/", "layout");
  return { id: s.id };
});

export const markMessages = action("EDITOR", z.object({ siteId, id: z.string(), remove: z.boolean() }), async (d, ctx) => {
  await getSiteFor(ctx, d.siteId);
  const where = { id: d.id, siteId: d.siteId };
  if (d.remove) await db.contactMessage.deleteMany({ where });
  else await db.contactMessage.updateMany({ where, data: { readAt: new Date() } });
  refresh(d.siteId);
});
