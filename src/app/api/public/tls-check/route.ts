import { db } from "@/server/db";
import { env } from "@/server/env";

/** Lo consulta Caddy antes de pedir un certificado (on_demand_tls › ask). */
export async function GET(req: Request) {
  const domain = new URL(req.url).searchParams.get("domain")?.toLowerCase() ?? "";
  const base = env.sitesBaseDomain.replace(/:\d+$/, "");
  const ok = domain === new URL(env.appUrl).hostname || (domain.endsWith(`.${base}`) ? await db.site.count({ where: { slug: domain.slice(0, -base.length - 1) } }) : await db.domain.count({ where: { host: domain } }));
  return new Response(null, { status: ok ? 200 : 404 });
}
