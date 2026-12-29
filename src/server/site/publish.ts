import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Prisma } from "@/generated/prisma/client";
import { FONT_KEYS, type FontKey } from "@/lib/site-config";
import { db } from "../db";
import { env, siteOrigin } from "../env";
import { PermanentError, UserError } from "../errors";
import { Vercel } from "../integrations/vercel";
import { Google } from "../integrations/google";
import { enqueue } from "../jobs/queue";
import { log } from "../log";
import { renderSite, usedFonts, type RenderedFile } from "../render";
import { readAsset } from "./assets";
import { siteHealth } from "./compliance";
import { loadSiteData } from "./load";

const KEEP_RELEASES = 10;

export const requestPublish = (site: { id: string; workspaceId: string }, reason: string) =>
  enqueue("site.publish", { siteId: site.id, workspaceId: site.workspaceId, payload: { reason }, dedupeKey: `publish:${site.id}` });

export async function readFont(key: string): Promise<Uint8Array<ArrayBuffer> | null> {
  if (!FONT_KEYS.includes(key as FontKey)) return null;
  return new Uint8Array(await readFile(path.join(process.cwd(), "public", "site-fonts", `${key}.woff2`)));
}

export const vercelName = (s: { id: string; slug: string }) => `awf-${s.slug}-${s.id.slice(-6)}`.slice(0, 60);

/** Genera una versión inmutable de la web y la pone en línea en el destino elegido. */
export async function publishSite(siteId: string, reason: string) {
  const { blockers } = await siteHealth(siteId);
  if (blockers.length) throw new PermanentError(`No se puede publicar todavía: ${blockers.map((b) => b.label.toLowerCase()).join("; ")}.`);
  const site = await db.site.findUniqueOrThrow({ where: { id: siteId }, include: { domains: { where: { isPrimary: true, status: "VERIFIED" } }, _count: { select: { articles: { where: { status: "PUBLISHED" } } } } } });
  const last = await db.release.aggregate({ where: { siteId }, _max: { number: true } });
  const release = await db.release.create({ data: { siteId, number: (last._max.number ?? 0) + 1, target: site.target, reason, articleCount: site._count.articles } });
  try {
    const primary = site.domains[0]?.host;
    const origin = primary ? `https://${primary}` : site.target === "VERCEL" ? `https://${vercelName(site)}.vercel.app` : siteOrigin(site.slug);
    const data = await loadSiteData(siteId);
    const files = renderSite(data, { origin, apiOrigin: env.appUrl });
    await db.releaseFile.createMany({ data: files.map((f) => ({ releaseId: release.id, ...f })) });
    let url = origin;
    if (site.target === "VERCEL") {
      const v = await Vercel.for(site.workspaceId);
      const projectId = site.vercelProjectId ?? (await v.ensureProject(vercelName(site)));
      if (!site.vercelProjectId) await db.site.update({ where: { id: siteId }, data: { vercelProjectId: projectId } });
      const d = await v.deploy(projectId, vercelName(site), await vercelBundle(siteId, files, usedFonts(data)));
      await db.release.update({ where: { id: release.id }, data: { deploymentId: d.id } });
      const final = await waitReady(v, d.id);
      if (!primary) url = final.alias?.length ? `https://${[...final.alias].sort((a, b) => a.length - b.length)[0]}` : `https://${final.url}`;
    }
    await goLive(siteId, release.id, { url, fileCount: files.length });
    await log({ action: "site.published", workspaceId: site.workspaceId, siteId, detail: { release: release.number, reason, files: files.length, target: site.target } });
    if (site.gscProperty && primary) await enqueue("google.sitemap", { siteId, workspaceId: site.workspaceId, dedupeKey: `sitemap:${siteId}` });
    await prune(siteId);
    return url;
  } catch (e) {
    await db.release.update({ where: { id: release.id }, data: { status: "FAILED", error: e instanceof UserError ? e.message : "Error interno al generar la web" } });
    await db.releaseFile.deleteMany({ where: { releaseId: release.id } });
    throw e;
  }
}

async function goLive(siteId: string, releaseId: string, data: Prisma.ReleaseUpdateInput) {
  const now = new Date();
  const site = await db.site.findUniqueOrThrow({ where: { id: siteId }, select: { publishedAt: true } });
  await db.$transaction([
    db.release.updateMany({ where: { siteId, status: "LIVE" }, data: { status: "SUPERSEDED" } }),
    db.release.update({ where: { id: releaseId }, data: { ...data, status: "LIVE" } }),
    db.site.update({ where: { id: siteId }, data: { liveReleaseId: releaseId, status: "PUBLISHED", publishedAt: site.publishedAt ?? now } }),
  ]);
}

async function waitReady(v: Vercel, id: string) {
  for (let i = 0; i < 60; i++) {
    const d = await v.deployment(id);
    if (d.readyState === "READY") return d;
    if (["ERROR", "CANCELED", "BLOCKED"].includes(d.readyState)) throw new PermanentError(`Vercel no completó el despliegue (${d.readyState}). ${d.errorMessage ?? ""}`.trim());
    await new Promise((r) => setTimeout(r, 3000));
  }
  throw new UserError("El despliegue en Vercel tarda más de lo normal. Se reintentará.");
}

/** Vuelve a poner en línea una versión anterior sin regenerarla. */
export async function rollback(siteId: string, releaseId: string) {
  const r = await db.release.findFirst({ where: { id: releaseId, siteId, status: "SUPERSEDED" }, include: { files: true, site: true } });
  if (!r?.files.length) throw new UserError("Esa versión ya no está disponible.");
  if (r.target !== r.site.target) throw new UserError("Esa versión se publicó en otro destino. Cambia el destino antes de recuperarla.");
  if (r.target === "VERCEL") {
    const v = await Vercel.for(r.site.workspaceId);
    const fonts = FONT_KEYS.filter((k) => r.files.some((f) => f.body.includes(`/fonts/${k}.woff2`)));
    const d = await v.deploy(r.site.vercelProjectId!, vercelName(r.site), await vercelBundle(siteId, r.files.map((f) => ({ ...f, location: f.location ?? undefined })), fonts));
    await waitReady(v, d.id);
  }
  await goLive(siteId, releaseId, {});
}

async function prune(siteId: string) {
  const old = await db.release.findMany({ where: { siteId, status: { in: ["SUPERSEDED", "FAILED"] } }, orderBy: { number: "desc" }, skip: KEEP_RELEASES - 1, select: { id: true } });
  if (old.length) await db.release.deleteMany({ where: { id: { in: old.map((r) => r.id) } } });
}

const enc = (s: string) => new TextEncoder().encode(s) as Uint8Array<ArrayBuffer>;
export const diskName = (p: string) => (p === "/" ? "index.html" : /\.(xml|txt|svg)$/.test(p) ? p.slice(1) : `${p.slice(1)}.html`);

/** Web estática completa, lista para cualquier hosting. */
export async function staticBundle(siteId: string, files: RenderedFile[], fonts: string[]) {
  const out: { path: string; data: Uint8Array<ArrayBuffer> }[] = files.filter((f) => f.status !== 301).map((f) => ({ path: diskName(f.path), data: enc(f.body) }));
  for (const k of fonts) { const d = await readFont(k); if (d) out.push({ path: `fonts/${k}.woff2`, data: d }); }
  const media = new Set(files.flatMap((f) => [...f.body.matchAll(/\/media\/([\w-]+)-(\d+)\.webp/g)].map((m) => `${m[1]}|${m[2]}`)));
  for (const m of media) {
    const [id, w] = m.split("|") as [string, string];
    const d = await readAsset(siteId, id, +w);
    if (d) out.push({ path: `media/${id}-${w}.webp`, data: d });
  }
  return out;
}

async function vercelBundle(siteId: string, files: RenderedFile[], fonts: string[]) {
  const immutable = [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }];
  const config = {
    cleanUrls: true, trailingSlash: false,
    redirects: files.filter((f) => f.status === 301).map((f) => ({ source: f.path, destination: f.location, statusCode: 301 })),
    headers: [
      { source: "/fonts/(.*)", headers: immutable }, { source: "/media/(.*)", headers: immutable },
      { source: "/(.*)", headers: [{ key: "X-Content-Type-Options", value: "nosniff" }, { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" }] },
    ],
  };
  return [...(await staticBundle(siteId, files, fonts)), { path: "vercel.json", data: enc(JSON.stringify(config)) }];
}

export async function submitSitemap(siteId: string) {
  const s = await db.site.findUniqueOrThrow({ where: { id: siteId }, include: { domains: { where: { isPrimary: true, status: "VERIFIED" } } } });
  const host = s.domains[0]?.host;
  if (!s.gscProperty || !host) throw new PermanentError("Hace falta un dominio verificado y una propiedad de Search Console.");
  await new Google(s.workspaceId).submitSitemap(s.gscProperty, `https://${host}/sitemap.xml`);
}
