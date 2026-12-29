import { zipSync } from "fflate";
import { getSession, getSiteFor, hasRole } from "@/server/auth";
import { db } from "@/server/db";
import { env, siteOrigin } from "@/server/env";
import { renderSite, usedFonts } from "@/server/render";
import { exportSite } from "@/server/site/backup";
import { loadSiteData } from "@/server/site/load";
import { staticBundle } from "@/server/site/publish";

export const maxDuration = 300;

/** ?type=zip: web estática · ?type=backup[&id=…]: copia de seguridad */
export async function GET(req: Request, { params }: { params: Promise<{ siteId: string }> }) {
  const s = await getSession();
  if (!s || !hasRole(s.role, "EDITOR")) return new Response("No autorizado", { status: 401 });
  const site = await getSiteFor(s, (await params).siteId).catch(() => null);
  if (!site) return new Response("No encontrada", { status: 404 });
  const q = new URL(req.url).searchParams;
  const file = (name: string, type: string, body: Uint8Array<ArrayBuffer>) => new Response(new Blob([body]).stream(), { headers: { "Content-Type": type, "Content-Disposition": `attachment; filename="${name}"`, "Cache-Control": "no-store" } });
  const day = new Date().toISOString().slice(0, 10);
  if (q.get("type") === "zip") {
    const primary = await db.domain.findFirst({ where: { siteId: site.id, isPrimary: true, status: "VERIFIED" } });
    const data = await loadSiteData(site.id);
    const files = renderSite(data, { origin: siteOrigin(site.slug, primary?.host), apiOrigin: env.appUrl });
    return file(`${site.slug}-${day}.zip`, "application/zip", new Uint8Array(zipSync(Object.fromEntries((await staticBundle(site.id, files, usedFonts(data))).map((f) => [f.path, f.data])))));
  }
  const id = q.get("id");
  const stored = id ? await db.backup.findFirst({ where: { id, siteId: site.id } }) : null;
  if (id && !stored) return new Response("No encontrada", { status: 404 });
  return file(`${site.slug}-${day}.awf.json.gz`, "application/gzip", stored ? stored.data : new Uint8Array(await exportSite(site.id)));
}
