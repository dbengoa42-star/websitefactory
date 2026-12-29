import "server-only";
import type { Site, WorkflowRun } from "@/generated/prisma/client";
import type { TaskStatus } from "@/generated/prisma/enums";
import { brandSchema, themeSchema } from "@/lib/site-config";
import { slugify } from "@/lib/utils";
import { STEPS, type StepKey } from "@/lib/workflow";
import { getAI } from "../ai";
import { blueprintPrompt, DESIGN_SYSTEM, pagesPrompt, translatePrompt } from "../ai/prompts";
import { blueprintSchema, nicheReportSchema, pagesSchema, translationSchema, type Blueprint } from "../ai/schemas";
import { db } from "../db";
import { PermanentError, publicMessage, UserError } from "../errors";
import { enqueue } from "../jobs/queue";
import { planArticles, requestGeneration } from "./articles";
import { siteHealth } from "./compliance";
import { normalizeTheme, rebuildNav } from "./create";
import { publishSite } from "./publish";
import { runResearch } from "./research";
import { cleanHtml } from "./sanitize";

type Data = { blueprint?: Blueprint; researchId?: string; articleIds?: string[]; requested?: string[] };
type Outcome = { status: Extract<TaskStatus, "COMPLETED" | "NEEDS_REVIEW" | "RUNNING">; message: string; data?: Partial<Data> };
type StepFn = (c: { site: Site; run: WorkflowRun; data: Data }) => Promise<Outcome>;
const done = (message: string, data?: Partial<Data>): Outcome => ({ status: "COMPLETED", message, data });

export async function startWorkflow(site: Pick<Site, "id" | "workspaceId">, articleCount: number, researchId?: string) {
  await getAI(site.workspaceId);
  if (await db.workflowRun.findFirst({ where: { siteId: site.id, status: { not: "COMPLETED" } } })) throw new UserError("Esta web ya tiene un proceso en marcha. Reanúdalo desde Automatización.");
  const run = await db.workflowRun.create({ data: { siteId: site.id, articleCount, status: "RUNNING", data: researchId ? { researchId } : {}, steps: { create: STEPS.map((s, position) => ({ key: s.key, position })) } } });
  await advanceLater(site, run.id);
  return run;
}
export const advanceLater = (site: Pick<Site, "id" | "workspaceId">, runId: string) =>
  enqueue("workflow.advance", { siteId: site.id, workspaceId: site.workspaceId, payload: { runId }, dedupeKey: `wf:${runId}` });

const steps: Record<StepKey, StepFn> = {
  intake: async ({ site }) => done(`Nicho: ${site.niche}`),

  research: async ({ site, data }) => {
    let r = data.researchId ? await db.research.findFirst({ where: { id: data.researchId, workspaceId: site.workspaceId } }) : null;
    if (!r) r = await db.research.create({ data: { workspaceId: site.workspaceId, siteId: site.id, niche: site.niche, language: site.language, country: site.country } });
    await db.workflowRun.updateMany({ where: { siteId: site.id, status: "RUNNING" }, data: { data: { ...data, researchId: r.id } } });
    if (r.status !== "COMPLETED") await runResearch(r.id);
    const n = await db.keyword.count({ where: { siteId: site.id } });
    return done(`${n} palabras clave agrupadas por tema`, { researchId: r.id });
  },

  architecture: async ({ site, data }) => {
    const ai = await getAI(site.workspaceId);
    const r = data.researchId ? await db.research.findUnique({ where: { id: data.researchId } }) : null;
    const report = r?.report ? nicheReportSchema.safeParse(r.report).data : undefined;
    const bp = await ai.object({ system: DESIGN_SYSTEM, prompt: blueprintPrompt(site, report && JSON.stringify({ resumen: report.summary, publico: report.audience, subnichos: report.subniches, clusters: report.clusters.map((c) => c.name), huecos: report.contentGaps })), schema: blueprintSchema, meta: { workspaceId: site.workspaceId, siteId: site.id, task: "blueprint" } });
    if (!(await db.category.count({ where: { siteId: site.id } }))) {
      const seen = new Set<string>();
      const cats = bp.categories.slice(0, 8).map((c) => ({ ...c, slug: slugify(c.name) })).filter((c) => c.slug && !seen.has(c.slug) && seen.add(c.slug));
      await db.category.createMany({ data: cats.map((c, position) => ({ siteId: site.id, name: c.name.slice(0, 80), slug: c.slug, description: c.description.slice(0, 300), position })) });
    }
    await rebuildNav(site.id);
    return done(`${bp.categories.length} categorías y menú de navegación`, { blueprint: bp });
  },

  design: async ({ site, data }) => {
    const bp = data.blueprint;
    if (!bp) throw new PermanentError("Falta la arquitectura. Vuelve a ejecutar el paso anterior.");
    const theme = themeSchema.safeParse({ ...bp.theme, radius: Math.min(24, Math.max(0, bp.theme.radius)) });
    await db.site.update({
      where: { id: site.id },
      data: {
        name: bp.name.trim().slice(0, 80) || site.name, tagline: site.tagline || bp.tagline.slice(0, 160), description: site.description || bp.description.slice(0, 200),
        ...(theme.success ? { theme: normalizeTheme(theme.data) } : {}),
        brand: brandSchema.parse({ logoShape: bp.logo.shape, monogram: [...bp.logo.monogram].slice(0, 2).join("") }),
      },
    });
    return done("Logotipo, colores, tipografías y composición");
  },

  pages: async ({ site }) => {
    const ai = await getAI(site.workspaceId);
    const [cats, pages] = await Promise.all([db.category.findMany({ where: { siteId: site.id }, orderBy: { position: "asc" } }), db.page.findMany({ where: { siteId: site.id } })]);
    const meta = { workspaceId: site.workspaceId, siteId: site.id, task: "pages" };
    const internal = new Set(["/", ...pages.map((p) => `/${p.slug}`), ...cats.map((c) => `/c/${c.slug}`)]);
    const clean = (h: string) => cleanHtml(h, { internal, external: new Set() });
    const t = await ai.object({ system: DESIGN_SYSTEM, prompt: pagesPrompt(site, cats.map((c) => c.name)), schema: pagesSchema, meta });
    const texts: Record<string, string> = { HOME: t.homeHtml, ABOUT: t.aboutHtml, CONTACT: t.contactHtml };
    for (const p of pages) if (texts[p.type] && !p.contentHtml) await db.page.update({ where: { id: p.id }, data: { contentHtml: clean(texts[p.type]!) } });
    if (!["es", "en"].includes(site.language)) {
      for (const p of pages.filter((x) => ["PRIVACY", "COOKIES", "LEGAL"].includes(x.type))) {
        const r = await ai.object({ system: "Eres traductor jurado de textos legales para webs.", prompt: translatePrompt(p.contentHtml, site.language), schema: translationSchema, meta });
        await db.page.update({ where: { id: p.id }, data: { contentHtml: cleanHtml(r.html) } });
      }
    }
    return done("Portada, sobre nosotros, contacto y textos legales");
  },

  calendar: async ({ site, run, data }) => {
    if (data.articleIds?.length) return done(`${data.articleIds.length} artículos planificados`);
    const ids = await planArticles(site.id, Math.max(run.articleCount, 12));
    if (!ids.length) throw new UserError("La IA no propuso artículos nuevos.");
    return done(`${ids.length} artículos planificados`, { articleIds: ids.slice(0, run.articleCount) });
  },

  articles: async ({ site, data }) => {
    const ids = data.articleIds ?? [];
    const requested = new Set(data.requested ?? []);
    const list = await db.article.findMany({ where: { id: { in: ids }, status: { not: "ARCHIVED" } } });
    const failed = list.filter((a) => a.status === "IDEA" && requested.has(a.id));
    if (failed.length) throw new PermanentError(`${failed.length} de ${list.length} artículos no se generaron. Abre el artículo para ver la causa y pulsa Reintentar.`);
    for (const a of list) if (a.status === "IDEA") { await requestGeneration(site, a.id); requested.add(a.id); }
    const pending = (await db.article.count({ where: { id: { in: ids }, status: { in: ["IDEA", "GENERATING"] } } }));
    const msg = `${list.length - pending} de ${list.length} borradores listos`;
    return pending ? { status: "RUNNING", message: msg, data: { requested: [...requested] } } : done(msg);
  },

  review: async ({ data }) => {
    const pending = await db.article.count({ where: { id: { in: data.articleIds ?? [] }, status: { in: ["IN_REVIEW", "CHANGES_REQUESTED", "GENERATING", "IDEA"] } } });
    return pending ? { status: "NEEDS_REVIEW", message: `Quedan ${pending} artículos por aprobar o archivar` } : done("Contenido revisado por una persona");
  },

  seo: async ({ site }) => {
    const h = await siteHealth(site.id);
    const weak = [...h.articleScores.values()].filter((s) => s.score < 75).length;
    return done(`SEO Score de la web: ${h.score.score}. ${weak ? `${weak} artículos por debajo de 75` : "Todos los artículos superan 75"}`);
  },

  compliance: async ({ site }) => {
    const { blockers } = await siteHealth(site.id);
    return blockers.length ? { status: "NEEDS_REVIEW", message: blockers.map((b) => b.label).join(" · ") } : done("Requisitos previos a la publicación completos");
  },

  adsense: async ({ site }) => done(!site.publisherId ? "Sin Publisher ID: se publica sin anuncios y podrás añadirlos después" : site.adsEnabled ? "Anuncios activados" : "Código de verificación y ads.txt listos; anuncios desactivados"),

  publish: async ({ site, data }) => {
    await db.article.updateMany({ where: { id: { in: data.articleIds ?? [] }, status: "APPROVED" }, data: { status: "PUBLISHED", publishedAt: new Date() } });
    return done(`En línea en ${await publishSite(site.id, "Proceso de creación")}`);
  },
};

/** Avanza todo lo posible. La cola garantiza que no hay dos avances a la vez para la misma web. */
export async function advance(runId: string, lastAttempt: boolean) {
  for (;;) {
    const run = await db.workflowRun.findUnique({ where: { id: runId }, include: { steps: { orderBy: { position: "asc" } }, site: true } });
    if (!run || run.paused || run.status === "COMPLETED") return;
    const step = run.steps.find((s) => s.status !== "COMPLETED");
    if (!step) {
      await db.workflowRun.update({ where: { id: runId }, data: { status: "COMPLETED" } });
      return;
    }
    await db.workflowStep.update({ where: { id: step.id }, data: { status: "RUNNING", startedAt: step.startedAt ?? new Date() } });
    await db.workflowRun.update({ where: { id: runId }, data: { status: "RUNNING" } });
    const data = (run.data ?? {}) as Data;
    let o: Outcome;
    try {
      o = await steps[step.key as StepKey]({ site: run.site, run, data });
    } catch (e) {
      const message = publicMessage(e);
      if (!lastAttempt && !(e instanceof PermanentError)) {
        await db.workflowStep.update({ where: { id: step.id }, data: { message: `${message} Se reintentará.` } });
        throw e;
      }
      await db.workflowStep.update({ where: { id: step.id }, data: { status: "ERROR", message, finishedAt: new Date() } });
      await db.workflowRun.update({ where: { id: runId }, data: { status: "ERROR" } });
      throw e instanceof PermanentError ? e : new PermanentError(message);
    }
    if (o.data) {
      const fresh = await db.workflowRun.findUniqueOrThrow({ where: { id: runId }, select: { data: true } });
      await db.workflowRun.update({ where: { id: runId }, data: { data: JSON.parse(JSON.stringify({ ...(fresh.data as object), ...o.data })) } });
    }
    await db.workflowStep.update({ where: { id: step.id }, data: { status: o.status, message: o.message, finishedAt: o.status === "COMPLETED" ? new Date() : null } });
    if (o.status !== "COMPLETED") {
      await db.workflowRun.update({ where: { id: runId }, data: { status: o.status } });
      return;
    }
  }
}

export async function setPaused(run: WorkflowRun, site: Site, paused: boolean) {
  await db.workflowRun.update({ where: { id: run.id }, data: { paused } });
  if (!paused) await advanceLater(site, run.id);
}

/** Reintenta el paso con error. */
export async function retry(run: WorkflowRun, site: Site) {
  const step = await db.workflowStep.findFirst({ where: { runId: run.id, status: { not: "COMPLETED" } }, orderBy: { position: "asc" } });
  if (step?.key === "articles") await db.workflowRun.update({ where: { id: run.id }, data: { data: { ...(run.data as object), requested: [] } } });
  await db.workflowRun.update({ where: { id: run.id }, data: { status: "RUNNING", paused: false } });
  if (step) await db.workflowStep.update({ where: { id: step.id }, data: { status: "PENDING", message: "" } });
  await advanceLater(site, run.id);
}
