import { db } from "@/server/db";
import { env } from "@/server/env";
import { readPreviewToken } from "@/server/preview";
import { renderSite } from "@/server/render";
import { serveStatic } from "@/server/serve";
import { loadSiteData } from "@/server/site/load";

export async function GET(_req: Request, { params }: { params: Promise<{ token: string; path?: string[] }> }) {
  const { token, path: parts } = await params;
  const siteId = readPreviewToken(token);
  if (!siteId || !(await db.site.count({ where: { id: siteId } }))) return new Response("La vista previa ha caducado. Vuelve a abrirla desde el panel.", { status: 404, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  const path = "/" + (parts ?? []).join("/");
  const file = await serveStatic(siteId, path);
  if (file) return file;
  const files = renderSite(await loadSiteData(siteId, { includeDrafts: true }), { origin: env.appUrl, basePath: `/preview/${token}`, preview: true, apiOrigin: env.appUrl });
  const hit = files.find((f) => f.path === path && !f.location) ?? files.find((f) => f.path === "/404")!;
  return new Response(hit.body, {
    status: hit.status ?? 200,
    // `sandbox` sin allow-same-origin: el contenido no puede leer cookies ni datos del panel.
    headers: { "Content-Type": hit.contentType, "Cache-Control": "no-store", "X-Robots-Tag": "noindex", "Content-Security-Policy": "sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox; frame-ancestors 'self'" },
  });
}
