import "server-only";
import { readJson, seoSchema } from "@/lib/site-config";
import { db } from "../db";
import { UserError } from "../errors";
import { connections } from "../integrations/credentials";
import { log } from "../log";
import { rateLimit } from "../ratelimit";
import { publishDue, requestGeneration } from "../site/articles";
import { handlers } from "./handlers";
import { enqueue, runDue } from "./queue";

/** Un ciclo del planificador: lo invocan el cron de Vercel o el worker. */
export async function tick(budgetMs: number) {
  const published = await publishDue();
  await prepareUpcoming();
  const today = new Date().toISOString().slice(0, 10);
  if (await rateLimit(`daily:${today}`, 1, 2 * 86400)) await daily();
  return { published, jobs: await runDue(handlers, { budgetMs }) };
}

/** Borradores automáticos para las webs que lo han activado. Quedan pendientes de revisión. */
async function prepareUpcoming() {
  const soon = await db.article.findMany({ where: { status: "IDEA", contentHtml: "", plannedFor: { lte: new Date(Date.now() + 3 * 864e5) }, site: { status: "PUBLISHED" } }, include: { site: true }, orderBy: { plannedFor: "asc" }, take: 20 });
  for (const a of soon) {
    if (!readJson(seoSchema, a.site.seo, {}).autoGenerate || (a.reviewNotes as unknown[]).length) continue; // con notas: ya falló antes
    await requestGeneration(a.site, a.id).catch(async (e) => {
      if (a.status === "IDEA") await db.article.updateMany({ where: { id: a.id, status: "GENERATING" }, data: { status: "IDEA" } });
      if (!(e instanceof UserError)) throw e;
    });
  }
}

async function daily() {
  const day = (n: number) => new Date(Date.now() - n * 864e5);
  await db.session.deleteMany({ where: { expiresAt: { lt: new Date() } } });
  await db.rateLimit.deleteMany({ where: { resetAt: { lt: new Date() } } });
  await db.job.deleteMany({ where: { status: { in: ["DONE", "FAILED", "CANCELLED"] }, finishedAt: { lt: day(14) } } });
  await db.auditLog.deleteMany({ where: { createdAt: { lt: day(90) } } });
  const sites = await db.site.findMany();
  const conn = new Map<string, Awaited<ReturnType<typeof connections>>>();
  for (const s of sites) {
    if (!conn.has(s.workspaceId)) conn.set(s.workspaceId, await connections(s.workspaceId));
    await enqueue("site.backup", { siteId: s.id, workspaceId: s.workspaceId, payload: { kind: "daily" }, dedupeKey: `backup:${s.id}` });
    if (conn.get(s.workspaceId)!.google && (s.gscProperty || s.ga4PropertyId || s.publisherId)) await enqueue("google.sync", { siteId: s.id, workspaceId: s.workspaceId, dedupeKey: `sync:${s.id}` });
  }
  await log({ action: "daily.maintenance", detail: { sites: sites.length } });
}
