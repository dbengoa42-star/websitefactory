import "server-only";
import type { Article, Site } from "@/generated/prisma/client";
import { readJson, themeSchema } from "@/lib/site-config";
import { stripHtml } from "@/lib/utils";
import { db } from "../db";
import { UserError } from "../errors";
import { getCredentials } from "../integrations/credentials";
import { generatePhoto } from "../integrations/gemini";
import { downloadPhoto, searchPhotos, type Photo } from "../integrations/photos";
import { log } from "../log";
import { coverSvg, createAsset, type Variant } from "./assets";
import { topLevelBlocks } from "./sanitize";

/** Fotos que la IA puede repartir dentro del texto de un artículo, además de la portada. */
export const MAX_BODY_PHOTOS = 2;
export type PhotoIdea = { query: string; description: string };
export type BodyPhotoIdea = PhotoIdea & { heading: string };

export const assetFromPhoto = async (siteId: string, p: Photo) =>
  createAsset(siteId, await downloadPhoto(p), { alt: "", origin: p.provider === "pexels" ? "PEXELS" : "COMMONS", license: p.license, attribution: p.attribution, sourceUrl: p.pageUrl });
export const assetFromAI = async (site: Pick<Site, "id" | "workspaceId">, subject: string, context: string) =>
  createAsset(site.id, await generatePhoto({ workspaceId: site.workspaceId, siteId: site.id }, subject, context), { alt: "", origin: "AI" });
export const illustration = (site: Pick<Site, "id" | "theme">, seed: string) =>
  createAsset(site.id, Buffer.from(coverSvg(readJson(themeSchema, site.theme, {}), seed)), { alt: "", origin: "GENERATED" });

export const assetSrc = (a: { id: string; variants: unknown }) => `/media/${a.id}-${(a.variants as Variant[]).at(-1)!.w}.webp`;
const cleanAlt = (t: string) => t.replace(/[_-]+/g, " ").trim().slice(0, 200);

/** Primera foto disponible según la preferencia de la web, sin repetir ninguna. Devuelve null si no hay. */
async function findPhoto(site: Site, idea: PhotoIdea, context: string) {
  const attempt = async <T>(what: string, fn: () => Promise<T | null>): Promise<T | null> => {
    try { return await fn(); } catch (e) {
      await log({ action: "photo.failed", level: "warn", workspaceId: site.workspaceId, siteId: site.id, detail: { source: what, message: e instanceof UserError ? e.message : String(e) } });
      return null;
    }
  };
  if (site.imageMode === "illustration") return null;
  if (site.imageMode === "ai" && (await getCredentials(site.workspaceId, "GEMINI"))) {
    const r = await attempt("gemini", async () => ({ asset: await assetFromAI(site, idea.description, context), alt: cleanAlt(idea.description) }));
    if (r) return r;
  }
  for (const provider of ["pexels", "commons"] as const) {
    if (provider === "pexels" && !(await getCredentials(site.workspaceId, "PEXELS"))) continue;
    const r = await attempt(provider, async () => {
      const used = new Set((await db.asset.findMany({ where: { siteId: site.id, sourceUrl: { not: null } }, select: { sourceUrl: true } })).map((a) => a.sourceUrl));
      const hit = (await searchPhotos(site.workspaceId, provider, idea.query, "en")).find((p) => !used.has(p.pageUrl));
      // El texto alternativo sale del título real de la foto, no de lo que la IA imaginó.
      return hit ? { asset: await assetFromPhoto(site.id, hit), alt: cleanAlt(hit.title) } : null;
    });
    if (r) return r;
  }
  return null;
}

const key = (s: string) => stripHtml(s).toLowerCase().replace(/\s+/g, " ").trim();
const escAttr = (s: string) => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
export const imgTag = (src: string, alt: string) => `<img src="${src}" alt="${escAttr(alt)}">`;

/** Coloca cada imagen tras el primer bloque de la sección indicada. Si el encabezado no existe, usa la siguiente sección libre. */
export function insertBodyImages(html: string, items: { heading: string; img: string }[]): string {
  if (!items.length) return html;
  const blocks = topLevelBlocks(html);
  const h2 = blocks.flatMap((b, i) => (b.tag === "h2" ? [i] : []));
  const at = new Map<number, string[]>(), taken = new Set<number>();
  for (const it of items) {
    const exact = h2.find((i) => key(blocks[i]!.html) === key(it.heading) && !taken.has(i));
    const pos = exact ?? h2.slice(1).find((i) => !taken.has(i)) ?? h2.find((i) => !taken.has(i));
    if (pos !== undefined) taken.add(pos);
    const next = pos === undefined ? blocks.length - 1 : Math.min(pos + 1, blocks.length - 1);
    at.set(next, [...(at.get(next) ?? []), it.img]);
  }
  return blocks.flatMap((b, i) => [b.html, ...(at.get(i) ?? [])]).join("\n");
}

/** Imágenes propias del texto y la sección en la que están, para conservarlas al reescribirlo. */
export function bodyImages(html: string): { heading: string; img: string }[] {
  let heading = "";
  return topLevelBlocks(html).flatMap((b) => {
    if (b.tag === "h2") heading = b.html;
    return [...b.html.matchAll(/<img\b[^>]*\bsrc="\/media\/[^>]*>/g)].map((m) => ({ heading, img: m[0] }));
  });
}

/** Busca o genera la portada y las fotos del texto. Que falte una foto nunca detiene el artículo. */
export async function illustrateArticle(site: Site, a: Article, featured: PhotoIdea, body: BodyPhotoIdea[]) {
  const data: { featuredAssetId?: string; featuredAlt?: string; contentHtml?: string } = {};
  if (!a.featuredAssetId) {
    const p = await findPhoto(site, featured, a.title);
    data.featuredAssetId = (p?.asset ?? (await illustration(site, a.id))).id;
    data.featuredAlt = p?.alt ?? `Ilustración abstracta para el artículo: ${featured.description}`.slice(0, 200);
  }
  const found: { heading: string; img: string }[] = [];
  for (const idea of body.slice(0, Math.max(0, MAX_BODY_PHOTOS - bodyImages(a.contentHtml).length))) {
    const p = await findPhoto(site, idea, a.title);
    if (p) found.push({ heading: idea.heading, img: imgTag(assetSrc(p.asset), p.alt) });
  }
  if (found.length) data.contentHtml = insertBodyImages(a.contentHtml, found);
  await db.article.update({ where: { id: a.id }, data });
}
