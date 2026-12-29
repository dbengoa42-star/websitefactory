import "server-only";
import { randomUUID } from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";
import { z } from "zod";
import { brandSchema, faqSchema, footerSchema, legalSchema, navSchema, reviewNotesSchema, seoSchema, sourcesSchema, themeSchema } from "@/lib/site-config";
import { db } from "../db";
import { UserError } from "../errors";
import { readAsset, type Variant } from "./assets";
import { uniqueSlug } from "./create";
import { cleanHtml } from "./sanitize";

const intent = z.enum(["INFORMATIONAL", "COMMERCIAL", "TRANSACTIONAL", "NAVIGATIONAL"]);
const source = z.enum(["AI_IDEA", "DATAFORSEO", "CSV", "MANUAL"]);
const id = z.string().regex(/^[\w-]{1,64}$/);
const slug = z.string().regex(/^[a-z0-9-]{0,100}$/);
const date = z.coerce.date();
const html = z.string().max(500_000).transform((h) => cleanHtml(h));

const backupSchema = z.object({
  format: z.literal("awf-backup-1"),
  site: z.object({
    name: z.string().max(120), niche: z.string(), language: z.string().max(5), country: z.string().max(5), audience: z.string(), siteType: z.string(), visualStyle: z.string(), imageMode: z.enum(["free", "ai", "illustration"]).default("free"), monetizationGoal: z.string(), tagline: z.string(), description: z.string(),
    theme: themeSchema, brand: brandSchema, nav: navSchema, footer: footerSchema, legal: legalSchema, seo: seoSchema,
    publisherId: z.string().regex(/^(?:ca-)?pub-\d{16}$/).nullable(), adsEnabled: z.boolean(), autoAds: z.boolean(), consentMode: z.enum(["GOOGLE_CMP", "BUILTIN"]), adsTxtExtra: z.string(), gaMeasurementId: z.string().nullable(), ga4PropertyId: z.string().nullable(), gscProperty: z.string().nullable(),
  }),
  categories: z.array(z.object({ id, name: z.string(), slug, description: z.string(), position: z.int() })),
  pages: z.array(z.object({ type: z.enum(["HOME", "ABOUT", "CONTACT", "PRIVACY", "COOKIES", "LEGAL", "CUSTOM"]), title: z.string(), slug, contentHtml: html, metaTitle: z.string(), metaDescription: z.string() })),
  assets: z.array(z.object({ id, alt: z.string(), origin: z.string(), license: z.string().nullable(), attribution: z.string().nullable(), sourceUrl: z.url({ protocol: /^https?$/ }).nullable(), files: z.array(z.object({ w: z.int().positive(), h: z.int().positive(), data: z.base64() })) })),
  articles: z.array(z.object({
    id, categoryId: id.nullable(), title: z.string(), slug, brief: z.string(), primaryKeyword: z.string(), secondaryKeywords: z.array(z.string()), intent, metaTitle: z.string(), metaDescription: z.string(), excerpt: z.string(), contentHtml: html,
    faq: faqSchema, sources: sourcesSchema, reviewNotes: reviewNotesSchema, featuredAssetId: id.nullable(), featuredAlt: z.string(), authorName: z.string(),
    status: z.enum(["IDEA", "GENERATING", "IN_REVIEW", "CHANGES_REQUESTED", "APPROVED", "SCHEDULED", "PUBLISHED", "ARCHIVED"]), plannedFor: date.nullable(), publishedAt: date.nullable(), contentUpdatedAt: date.nullable(), aiGenerated: z.boolean(),
  })),
  clusters: z.array(z.object({ id, name: z.string() })),
  keywords: z.array(z.object({ clusterId: id.nullable(), phrase: z.string(), intent, source, volume: z.int().nullable(), cpc: z.coerce.string().nullable(), competition: z.number().nullable(), difficulty: z.int().nullable(), metricsSource: source.nullable(), metricsAt: date.nullable(), aiPotential: z.int().nullable() })),
  adSlots: z.array(z.object({ placement: z.enum(["BELOW_TITLE", "IN_CONTENT", "BETWEEN_SECTIONS", "SIDEBAR", "END"]), slotId: z.string().regex(/^\d*$/), enabled: z.boolean(), device: z.enum(["ALL", "MOBILE", "DESKTOP"]) })),
  redirects: z.array(z.object({ fromPath: z.string(), toPath: z.string() })),
});
type Backup = z.output<typeof backupSchema>;

export async function exportSite(siteId: string) {
  const s = await db.site.findUniqueOrThrow({ where: { id: siteId }, include: { categories: true, pages: true, assets: true, articles: true, clusters: true, keywords: true, adSlots: true, redirects: true } });
  const assets = [];
  for (const a of s.assets) {
    const files = [];
    for (const v of a.variants as Variant[]) {
      const d = await readAsset(siteId, a.id, v.w);
      if (d) files.push({ w: v.w, h: v.h, data: Buffer.from(d).toString("base64") });
    }
    assets.push({ ...a, files });
  }
  const raw = JSON.parse(JSON.stringify({ format: "awf-backup-1", site: s, categories: s.categories, pages: s.pages, assets, articles: s.articles, clusters: s.clusters, keywords: s.keywords, adSlots: s.adSlots, redirects: s.redirects }));
  // El esquema descarta todo campo que no deba salir en la copia.
  return gzipSync(JSON.stringify(backupSchema.parse(raw)));
}

export async function createBackup(siteId: string, kind: string) {
  const data = await exportSite(siteId);
  const b = await db.backup.create({ data: { siteId, kind, sizeBytes: data.length, data: new Uint8Array(data) }, select: { id: true, sizeBytes: true } });
  const old = await db.backup.findMany({ where: { siteId, kind }, orderBy: { createdAt: "desc" }, skip: 7, select: { id: true } });
  if (old.length) await db.backup.deleteMany({ where: { id: { in: old.map((o) => o.id) } } });
  return b;
}

export function parseBackup(file: Uint8Array): Backup {
  try {
    // El límite evita que un archivo pequeño se expanda hasta agotar la memoria.
    return backupSchema.parse(JSON.parse(gunzipSync(file, { maxOutputLength: 300e6 }).toString("utf8")));
  } catch {
    throw new UserError("El archivo no es una copia de seguridad válida.");
  }
}

export async function importAsNewSite(workspaceId: string, b: Backup) {
  const site = await db.site.create({ data: { ...b.site, name: b.site.name, workspaceId, slug: await uniqueSlug(b.site.name), adsEnabled: false } });
  await fill(site.id, b);
  return site;
}

/** Sustituye el contenido de la web por el de la copia. No toca dominios ni versiones publicadas. */
export async function restoreInPlace(siteId: string, b: Backup) {
  await fill(siteId, b, true);
}

async function fill(siteId: string, b: Backup, replace = false) {
  const ids = new Map<string, string>();
  const map = (old: string) => ids.get(old) ?? (ids.set(old, randomUUID().replace(/-/g, "")), ids.get(old)!);
  const ref = (old: string | null, list: { id: string }[]) => (old && list.some((x) => x.id === old) ? map(old) : null);
  const media = (h: string) => h.replace(/\/media\/([\w-]+)-(\d+)\.webp/g, (_m, i: string, w: string) => `/media/${map(i)}-${w}.webp`);
  await db.$transaction(async (tx) => {
    if (replace) {
      const w = { where: { siteId } };
      await tx.article.deleteMany(w); await tx.page.deleteMany(w); await tx.category.deleteMany(w); await tx.keyword.deleteMany(w); await tx.cluster.deleteMany(w); await tx.adSlot.deleteMany(w); await tx.redirect.deleteMany(w);
      // Las imágenes anteriores se conservan: las versiones publicadas todavía las usan.
      await tx.site.update({ where: { id: siteId }, data: { ...b.site, legalReviewedAt: null } });
    }
    await tx.category.createMany({ data: b.categories.map((c) => ({ ...c, id: map(c.id), siteId })) });
    await tx.page.createMany({ data: b.pages.map((p) => ({ ...p, contentHtml: media(p.contentHtml), siteId })) });
    await tx.asset.createMany({ data: b.assets.map(({ files, ...a }) => ({ ...a, id: map(a.id), siteId, variants: files.map((f) => ({ w: f.w, h: f.h })) })) });
    for (const a of b.assets) await tx.assetBlob.createMany({ data: a.files.map((f) => ({ assetId: map(a.id), width: f.w, data: new Uint8Array(Buffer.from(f.data, "base64")) })) });
    await tx.article.createMany({ data: b.articles.map((a) => ({ ...a, id: map(a.id), siteId, status: a.status === "GENERATING" ? "IDEA" : a.status, contentHtml: media(a.contentHtml), categoryId: ref(a.categoryId, b.categories), featuredAssetId: ref(a.featuredAssetId, b.assets) })) });
    await tx.cluster.createMany({ data: b.clusters.map((c) => ({ ...c, id: map(c.id), siteId })) });
    await tx.keyword.createMany({ data: b.keywords.map((k) => ({ ...k, siteId, clusterId: ref(k.clusterId, b.clusters) })) });
    await tx.adSlot.createMany({ data: b.adSlots.map((a) => ({ ...a, siteId })) });
    await tx.redirect.createMany({ data: b.redirects.map((r) => ({ ...r, siteId })) });
  }, { timeout: 120_000, maxWait: 10_000 });
}
