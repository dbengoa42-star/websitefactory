"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { HOSTNAME } from "@/lib/site-config";
import { action } from "@/server/action";
import { getSiteFor } from "@/server/auth";
import { db } from "@/server/db";
import { UserError } from "@/server/errors";
import { Google } from "@/server/integrations/google";
import { enqueue } from "@/server/jobs/queue";
import { log } from "@/server/log";
import { siteHealth } from "@/server/site/compliance";
import { addDomain, checkDomain, removeDomain } from "@/server/site/domains";
import { requestPublish, rollback, submitSitemap } from "@/server/site/publish";
import { retry, setPaused, startWorkflow } from "@/server/site/workflow";

const siteId = z.string().min(1);
const refresh = (id: string) => revalidatePath(`/sites/${id}`, "layout");

export const publishNow = action("EDITOR", z.object({ siteId }), async (d, ctx) => {
  const s = await getSiteFor(ctx, d.siteId);
  const { blockers } = await siteHealth(s.id);
  if (blockers.length) throw new UserError(`Antes de publicar: ${blockers.map((b) => b.label).join("; ")}.`);
  // Primera publicación: salen los artículos aprobados.
  if (!s.liveReleaseId) await db.article.updateMany({ where: { siteId: s.id, status: "APPROVED" }, data: { status: "PUBLISHED", publishedAt: new Date() } });
  await requestPublish(s, "Publicación manual");
  await log({ action: "site.publish.requested", workspaceId: ctx.workspace.id, userId: ctx.user.id, siteId: s.id });
  refresh(s.id);
});

export const setTarget = action("ADMIN", z.object({ siteId, target: z.enum(["PLATFORM", "VERCEL"]) }), async (d, ctx) => {
  const s = await getSiteFor(ctx, d.siteId);
  if (s.target !== d.target && (await db.domain.count({ where: { siteId: s.id } }))) throw new UserError("Retira los dominios antes de cambiar de destino y vuelve a añadirlos después.");
  await db.site.update({ where: { id: s.id }, data: { target: d.target } });
  refresh(s.id);
});

export const rollbackRelease = action("ADMIN", z.object({ siteId, releaseId: z.string() }), async (d, ctx) => {
  await getSiteFor(ctx, d.siteId);
  await rollback(d.siteId, d.releaseId);
  await log({ action: "site.rollback", workspaceId: ctx.workspace.id, userId: ctx.user.id, siteId: d.siteId, detail: { releaseId: d.releaseId } });
  refresh(d.siteId);
});

export const connectDomain = action("ADMIN", z.object({ siteId, host: z.string().trim().toLowerCase().transform((h) => h.replace(/^https?:\/\//, "").replace(/\/.*$/, "")).pipe(z.string().regex(HOSTNAME, "Dominio no válido, por ejemplo miweb.com")) }), async (d, ctx) => {
  const s = await getSiteFor(ctx, d.siteId);
  await addDomain(s, d.host);
  await log({ action: "domain.added", workspaceId: ctx.workspace.id, userId: ctx.user.id, siteId: s.id, detail: { host: d.host } });
  refresh(s.id);
});
const domainRef = z.object({ siteId, domainId: z.string() });
export const verifyDomain = action("EDITOR", domainRef, async (d, ctx) => {
  const s = await getSiteFor(ctx, d.siteId);
  const dom = await db.domain.findFirst({ where: { id: d.domainId, siteId: s.id } });
  if (!dom) throw new UserError("Dominio no encontrado.");
  const r = await checkDomain(s, dom);
  refresh(s.id);
  return { status: r.status };
});
export const makePrimary = action("ADMIN", domainRef, async (d, ctx) => {
  const s = await getSiteFor(ctx, d.siteId);
  const dom = await db.domain.findFirst({ where: { id: d.domainId, siteId: s.id, status: "VERIFIED" } });
  if (!dom) throw new UserError("Verifica el dominio primero.");
  await db.$transaction([db.domain.updateMany({ where: { siteId: s.id }, data: { isPrimary: false } }), db.domain.update({ where: { id: dom.id }, data: { isPrimary: true } })]);
  if (s.status === "PUBLISHED") await requestPublish(s, `Dominio principal: ${dom.host}`);
  refresh(s.id);
});
export const deleteDomain = action("ADMIN", domainRef, async (d, ctx) => {
  const s = await getSiteFor(ctx, d.siteId);
  const dom = await db.domain.findFirst({ where: { id: d.domainId, siteId: s.id } });
  if (dom) await removeDomain(s, dom);
  refresh(s.id);
});

// ── Workflow
export const launchWorkflow = action("EDITOR", z.object({ siteId, articleCount: z.coerce.number().int().min(1).max(30) }), async (d, ctx) => {
  await startWorkflow(await getSiteFor(ctx, d.siteId), d.articleCount);
  refresh(d.siteId);
});
export const controlWorkflow = action("EDITOR", z.object({ runId: z.string(), op: z.enum(["pause", "resume", "retry"]) }), async (d, ctx) => {
  const run = await db.workflowRun.findFirst({ where: { id: d.runId, site: { workspaceId: ctx.workspace.id } }, include: { site: true } });
  if (!run) throw new UserError("Proceso no encontrado.");
  if (d.op === "retry") await retry(run, run.site);
  else await setPaused(run, run.site, d.op === "pause");
  refresh(run.siteId);
  revalidatePath("/tasks");
});
export const retryJob = action("EDITOR", z.object({ jobId: z.string() }), async (d, ctx) => {
  const j = await db.job.findFirst({ where: { id: d.jobId, workspaceId: ctx.workspace.id, status: "FAILED" } });
  if (!j) throw new UserError("Esta tarea no se puede reintentar.");
  if (j.type.startsWith("article.")) throw new UserError("Vuelve a generar el artículo desde su ficha.");
  if (j.type === "workflow.advance") throw new UserError("Usa Reintentar en el proceso de la web.");
  await enqueue(j.type, { siteId: j.siteId ?? undefined, workspaceId: j.workspaceId ?? undefined, payload: j.payload as object });
  await db.job.delete({ where: { id: j.id } });
  revalidatePath("/tasks");
});

// ── Google
export const syncMetrics = action("EDITOR", z.object({ siteId }), async (d, ctx) => {
  const s = await getSiteFor(ctx, d.siteId);
  if (!s.gscProperty && !s.ga4PropertyId && !s.publisherId) throw new UserError("Configura antes Search Console, Analytics o AdSense para esta web.");
  if (!(await db.integration.findFirst({ where: { workspaceId: ctx.workspace.id, provider: "GOOGLE" } }))) throw new UserError("Conecta tu cuenta de Google en Integraciones.");
  await enqueue("google.sync", { siteId: s.id, workspaceId: s.workspaceId, dedupeKey: `sync:${s.id}` });
});
export const sendSitemap = action("EDITOR", z.object({ siteId }), async (d, ctx) => {
  await getSiteFor(ctx, d.siteId);
  await submitSitemap(d.siteId);
});
export const inspectUrl = action("EDITOR", z.object({ siteId, path: z.string().max(300) }), async (d, ctx) => {
  const s = await getSiteFor(ctx, d.siteId);
  const dom = await db.domain.findFirst({ where: { siteId: s.id, isPrimary: true, status: "VERIFIED" } });
  if (!s.gscProperty || !dom) throw new UserError("Hace falta un dominio verificado y una propiedad de Search Console.");
  const r = await new Google(ctx.workspace.id).inspect(s.gscProperty, `https://${dom.host}${d.path}`);
  return { state: r.coverageState ?? "Sin datos", crawled: r.lastCrawlTime ?? null };
});
