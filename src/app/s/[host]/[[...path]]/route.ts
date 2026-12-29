import { db } from "@/server/db";
import { env } from "@/server/env";
import { serveStatic } from "@/server/serve";

const HTML = { "X-Content-Type-Options": "nosniff", "Referrer-Policy": "strict-origin-when-cross-origin", "Cache-Control": "public, max-age=0, s-maxage=60, stale-while-revalidate=600" };

async function resolve(host: string) {
  const base = env.sitesBaseDomain.toLowerCase();
  const include = { domains: { where: { isPrimary: true, status: "VERIFIED" as const }, select: { host: true } } };
  if (host.endsWith(`.${base}`)) return db.site.findUnique({ where: { slug: host.slice(0, -base.length - 1) }, include });
  const d = await db.domain.findUnique({ where: { host: host.replace(/:\d+$/, "") }, include: { site: { include } } });
  return d?.status === "VERIFIED" ? d.site : null;
}

const plain = (body: string, status: number) => new Response(body, { status, headers: { "Content-Type": "text/plain; charset=utf-8", "X-Robots-Tag": "noindex", "Cache-Control": "no-store" } });

/** Sirve la versión publicada de cada web según el dominio de la petición. */
export async function GET(req: Request, { params }: { params: Promise<{ host: string; path?: string[] }> }) {
  const { host: raw, path: parts } = await params;
  const host = decodeURIComponent(raw).toLowerCase();
  const site = await resolve(host);
  if (!site || site.target !== "PLATFORM" || site.status !== "PUBLISHED" || !site.liveReleaseId) return plain("Esta web no está disponible.", 404);

  const path = "/" + (parts ?? []).map(decodeURIComponent).join("/");
  const file = await serveStatic(site.id, path);
  if (file) return file;

  const primary = site.domains[0]?.host;
  if (primary && host.replace(/:\d+$/, "") !== primary) return new Response(null, { status: 301, headers: { Location: `https://${primary}${path}` } });

  const get = (p: string) => db.releaseFile.findUnique({ where: { releaseId_path: { releaseId: site.liveReleaseId!, path: p } } });
  const f = await get(path);
  if (f?.location) return new Response(null, { status: f.status, headers: { Location: f.location, "Cache-Control": "public, max-age=3600" } });
  if (f && path !== "/404") return new Response(f.body, { headers: { ...HTML, "Content-Type": f.contentType } });
  const nf = await get("/404");
  return nf ? new Response(nf.body, { status: 404, headers: { ...HTML, "Content-Type": nf.contentType } }) : plain("Página no encontrada.", 404);
}
