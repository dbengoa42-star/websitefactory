import "server-only";
import { put } from "@vercel/blob";
import sharp, { type Sharp } from "sharp";
import { mix } from "@/lib/color";
import type { Theme } from "@/lib/site-config";
import { db } from "../db";
import { env } from "../env";
import { UserError } from "../errors";

const WIDTHS = [480, 800, 1200];
export type Variant = { w: number; h: number; url?: string };
type Meta = { alt: string; origin: "UPLOAD" | "COMMONS" | "PEXELS" | "AI" | "GENERATED"; license?: string; attribution?: string; sourceUrl?: string };

/** Convierte a webp en varios tamaños, sin metadatos, y guarda en Blob o en PostgreSQL. */
export async function createAsset(siteId: string, input: Buffer, meta: Meta) {
  let base: Sharp;
  let width: number;
  try {
    base = sharp(input, { limitInputPixels: 60_000_000 }).rotate();
    width = (await base.metadata()).width;
  } catch {
    throw new UserError("El archivo no es una imagen válida.");
  }
  const targets = WIDTHS.filter((w) => w <= width);
  if (!targets.length) targets.push(width);
  const out = await Promise.all(targets.map((w) => base.clone().resize({ width: w }).webp({ quality: 78 }).toBuffer({ resolveWithObject: true })));
  const asset = await db.asset.create({ data: { siteId, variants: [], ...meta } });
  try {
    const variants: Variant[] = [];
    for (const { data, info } of out) {
      const v: Variant = { w: info.width, h: info.height };
      if (env.blobToken) v.url = (await put(`sites/${siteId}/${asset.id}-${info.width}.webp`, data, { access: "public", contentType: "image/webp", token: env.blobToken, addRandomSuffix: false })).url;
      else await db.assetBlob.create({ data: { assetId: asset.id, width: info.width, data: new Uint8Array(data) } });
      variants.push(v);
    }
    return await db.asset.update({ where: { id: asset.id }, data: { variants } });
  } catch (e) {
    await db.asset.delete({ where: { id: asset.id } }).catch(() => {});
    throw e;
  }
}

export async function readAsset(siteId: string, assetId: string, width: number): Promise<Uint8Array<ArrayBuffer> | null> {
  const a = await db.asset.findFirst({ where: { id: assetId, siteId }, select: { variants: true } });
  const v = (a?.variants as Variant[] | undefined)?.find((x) => x.w === width);
  if (!v) return null;
  if (v.url) {
    const r = await fetch(v.url);
    return r.ok ? new Uint8Array(await r.arrayBuffer()) : null;
  }
  return (await db.assetBlob.findUnique({ where: { assetId_width: { assetId, width } } }))?.data ?? null;
}

/** Portada abstracta original con la paleta de la web. Determinista por semilla. */
export function coverSvg(theme: Theme, seed: string): string {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  const rnd = () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
  const cols = [theme.primary, mix(theme.primary, theme.background, 0.35), mix(theme.primary, theme.background, 0.7), theme.accent, mix(theme.primary, "#000000", 0.35), theme.surface];
  const S = 225;
  let g = "";
  for (let y = 0; y < 3; y++)
    for (let x = 0; x < 6; x++) {
      const a = cols[Math.floor(rnd() * cols.length)]!, b = cols[Math.floor(rnd() * cols.length)]!;
      const X = x * S, Y = y * S, k = Math.floor(rnd() * 5), r = Math.floor(rnd() * 4) * 90;
      const shape = [
        `<path d="M0 0h${S}A${S} ${S} 0 0 1 0 ${S}z" fill="${b}"/>`,
        `<circle cx="${S / 2}" cy="${S / 2}" r="${S / 2.6}" fill="${b}"/>`,
        `<path d="M0 0h${S}L0 ${S}z" fill="${b}"/>`,
        `<path d="M0 ${S / 2}a${S / 2} ${S / 2} 0 0 1 ${S} 0z" fill="${b}"/>`,
        `<rect y="${S / 3}" width="${S}" height="${S / 3}" fill="${b}"/>`,
      ][k];
      g += `<g transform="translate(${X} ${Y}) rotate(${r} ${S / 2} ${S / 2})"><rect width="${S + 1}" height="${S + 1}" fill="${a}"/>${shape}</g>`;
    }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="675" viewBox="0 0 1200 675">${g}</svg>`;
}
