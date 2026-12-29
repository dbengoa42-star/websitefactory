import "server-only";
import { z } from "zod";
import type { Article, Site } from "@/generated/prisma/client";
import { faqSchema, readJson, reviewNotesSchema, sourcesSchema, themeSchema } from "@/lib/site-config";
import { stripHtml } from "@/lib/utils";
import { getAI } from "../ai";
import { ARTICLE_RESEARCH_SYSTEM, ARTICLE_SYSTEM, articlePrompt, articleResearchPrompt, planPrompt, REVIEW_SYSTEM, reviewPrompt } from "../ai/prompts";
import { articleSchema, planSchema, reviewSchema } from "../ai/schemas";
import { db } from "../db";
import { PermanentError, UserError } from "../errors";
import { downloadCommons, searchCommons } from "../integrations/commons";
import { enqueue } from "../jobs/queue";
import { coverSvg, createAsset } from "./assets";
import { freeSlug } from "./create";
import { requestPublish } from "./publish";
import { cleanHtml } from "./sanitize";
import { qualityBlockers } from "./seo-score";
import { keywordPriority } from "./research";

/** Lo que cambia al regenerar un artículo. En los publicados espera como propuesta. */
export const draftSchema = z.object({ title: z.string(), metaTitle: z.string(), metaDescription: z.string(), excerpt: z.string(), contentHtml: z.string(), faq: faqSchema, sources: sourcesSchema, reviewNotes: reviewNotesSchema.default([]) });
export type Draft = z.infer<typeof draftSchema>;

const LIVE = ["APPROVED", "SCHEDULED", "PUBLISHED"];

// ── Calendario editorial

export async function planArticles(siteId: string, count: number) {
  const s = await db.site.findUniqueOrThrow({ where: { id: siteId }, include: { categories: { orderBy: { position: "asc" } }, keywords: true, articles: { select: { title: true, primaryKeyword: true, plannedFor: true } } } });
  const used = new Set(s.articles.map((a) => a.primaryKeyword.toLowerCase()));
  const keywords = s.keywords
    .filter((k) => !used.has(k.phrase))
    .map((k) => ({ k, p: keywordPriority({ ...k, cpc: k.cpc === null ? null : Number(k.cpc) }) }))
    .sort((a, b) => (b.p?.value ?? 0) - (a.p?.value ?? 0))
    .slice(0, 80)
    .map(({ k, p }) => `${k.phrase}${k.volume !== null ? ` (volumen ${k.volume}${k.difficulty !== null ? `, dificultad ${k.difficulty}` : ""})` : p ? ` (potencial estimado ${k.aiPotential}/5)` : ""}`);
  const ai = await getAI(s.workspaceId);
  const plan = await ai.object({
    system: ARTICLE_SYSTEM, schema: planSchema, meta: { workspaceId: s.workspaceId, siteId, task: "plan" },
    prompt: planPrompt(s, count, s.categories.map((c) => c.name), keywords, s.articles.map((a) => `${a.title} [${a.primaryKeyword}]`)),
  });
  const seo = (s.seo ?? {}) as { articlesPerWeek?: number };
  const every = 7 / (seo.articlesPerWeek ?? 3);
  const latest = Math.max(Date.now(), ...s.articles.map((a) => +(a.plannedFor ?? 0)));
  const ids: string[] = [];
  for (const [i, a] of plan.articles.slice(0, count).entries()) {
    if (used.has(a.primaryKeyword.toLowerCase())) continue;
    used.add(a.primaryKeyword.toLowerCase());
    const day = new Date(latest + Math.round((i + 1) * every) * 864e5);
    day.setUTCHours(8, 0, 0, 0);
    const cat = s.categories.find((c) => c.name.toLowerCase() === a.category.trim().toLowerCase()) ?? s.categories[0];
    ids.push((await db.article.create({ data: { siteId, title: a.title.slice(0, 200), slug: await freeSlug(siteId, a.primaryKeyword || a.title), brief: a.brief, primaryKeyword: a.primaryKeyword.toLowerCase(), secondaryKeywords: a.secondaryKeywords.slice(0, 10), intent: a.intent, categoryId: cat?.id, plannedFor: day, aiGenerated: true } })).id);
  }
  return ids;
}

// ── Generación en tres tareas: documentación, redacción y revisión

async function assertDailyLimit(workspaceId: string) {
  const ws = await db.workspace.findUniqueOrThrow({ where: { id: workspaceId } });
  const since = new Date(Date.now() - 864e5);
  const [done, queued] = await Promise.all([
    db.aiUsage.count({ where: { workspaceId, task: "article.write", createdAt: { gte: since } } }),
    db.job.count({ where: { workspaceId, type: { in: ["article.research", "article.write"] }, status: { in: ["QUEUED", "RUNNING"] } } }),
  ]);
  if (done + queued >= ws.dailyArticleLimit) throw new PermanentError(`Límite de ${ws.dailyArticleLimit} artículos en 24 horas alcanzado. Puedes cambiarlo en Ajustes.`);
}

export async function requestGeneration(site: Pick<Site, "id" | "workspaceId">, articleId: string) {
  await getAI(site.workspaceId); // falla pronto si no hay clave
  await assertDailyLimit(site.workspaceId);
  const a = await db.article.findFirstOrThrow({ where: { id: articleId, siteId: site.id } });
  const refresh = a.status === "PUBLISHED" || a.status === "SCHEDULED" || a.status === "APPROVED";
  if (!refresh) {
    const r = await db.article.updateMany({ where: { id: articleId, status: { in: ["IDEA", "IN_REVIEW", "CHANGES_REQUESTED"] } }, data: { status: "GENERATING" } });
    if (!r.count) throw new UserError("Este artículo ya se está generando o está archivado.");
  }
  const ok = await enqueue("article.research", { siteId: site.id, workspaceId: site.workspaceId, payload: { articleId, refresh, previous: a.status }, dedupeKey: `article:${articleId}` });
  if (!ok) throw new UserError("Este artículo ya está en la cola.");
}

const load = (id: string) => db.article.findUnique({ where: { id }, include: { site: true } });

export async function researchArticle(payload: { articleId: string; refresh: boolean; previous: string }) {
  const a = await load(payload.articleId);
  if (!a) return;
  const ai = await getAI(a.site.workspaceId);
  const { notes, sources } = await ai.research({ system: ARTICLE_RESEARCH_SYSTEM, prompt: articleResearchPrompt(a.site, a), country: a.site.country, maxSearches: 6, meta: { workspaceId: a.site.workspaceId, siteId: a.siteId, task: "article.research" } });
  await enqueue("article.write", { siteId: a.siteId, workspaceId: a.site.workspaceId, payload: { ...payload, notes, sources: sources.slice(0, 40) }, dedupeKey: `article:${a.id}:write` });
}

export async function writeArticle(payload: { articleId: string; refresh: boolean; previous: string; notes: string; sources: { title: string; url: string }[] }) {
  const a = await load(payload.articleId);
  if (!a) return;
  const { site } = a;
  const [others, categories] = await Promise.all([
    db.article.findMany({ where: { siteId: site.id, id: { not: a.id }, status: { not: "ARCHIVED" } }, select: { title: true, slug: true }, orderBy: { createdAt: "asc" }, take: 150 }),
    db.category.findMany({ where: { siteId: site.id }, select: { name: true, slug: true } }),
  ]);
  const internal = [...others.map((o) => ({ title: o.title, path: `/${o.slug}` })), ...categories.map((c) => ({ title: `Categoría: ${c.name}`, path: `/c/${c.slug}` }))];
  const ai = await getAI(site.workspaceId);
  const d = await ai.object({
    system: ARTICLE_SYSTEM, schema: articleSchema, effort: "high", meta: { workspaceId: site.workspaceId, siteId: site.id, task: "article.write" },
    prompt: articlePrompt(site, a, payload.notes, payload.sources, internal, a.contentHtml || undefined),
  });
  // Solo sobreviven los enlaces a rutas existentes y a fuentes que aparecieron en la búsqueda.
  const allowed = new Map(payload.sources.map((s) => [s.url, s]));
  const contentHtml = cleanHtml(d.contentHtml, { internal: new Set(internal.map((i) => i.path)), external: new Set(allowed.keys()) });
  if (!stripHtml(contentHtml)) throw new UserError("La IA devolvió un artículo vacío.");
  const draft: Draft = {
    title: d.title.trim().slice(0, 200), metaTitle: d.metaTitle.trim().slice(0, 120), metaDescription: d.metaDescription.trim().slice(0, 300), excerpt: d.excerpt.trim().slice(0, 500), contentHtml,
    faq: readJson(faqSchema, d.faq.slice(0, 10).map((f) => ({ question: f.question, answer: stripHtml(f.answer) })), []),
    sources: d.sourceUrls.flatMap((u) => allowed.get(u) ?? []).filter((s, i, all) => all.findIndex((x) => x.url === s.url) === i), reviewNotes: [],
  };
  if (payload.refresh) await db.article.update({ where: { id: a.id }, data: { pendingDraft: draft } });
  else {
    await saveRevision(a, "Antes de regenerar con IA");
    const image = a.featuredAssetId ? {} : await pickImage(site, a.id, d.imageQuery, d.imageAlt);
    await db.article.update({ where: { id: a.id }, data: { ...draft, ...image, aiGenerated: true } });
  }
  await enqueue("article.review", { siteId: site.id, workspaceId: site.workspaceId, payload: { articleId: a.id, refresh: payload.refresh, previous: payload.previous, notes: payload.notes }, dedupeKey: `article:${a.id}:review` });
}

export async function reviewArticle(payload: { articleId: string; refresh: boolean; notes: string }) {
  const a = await load(payload.articleId);
  if (!a) return;
  const draft = payload.refresh ? draftSchema.nullable().catch(null).parse(a.pendingDraft) : null;
  if (payload.refresh && !draft) return;
  const ai = await getAI(a.site.workspaceId);
  const html = (draft ?? a).contentHtml;
  const r = await ai.object({ system: REVIEW_SYSTEM, prompt: reviewPrompt((draft ?? a).title, html, payload.notes), schema: reviewSchema, meta: { workspaceId: a.site.workspaceId, siteId: a.siteId, task: "article.review" } });
  if (draft) await db.article.update({ where: { id: a.id }, data: { pendingDraft: { ...draft, reviewNotes: r.issues } } });
  else await db.article.update({ where: { id: a.id }, data: { reviewNotes: r.issues, ...(a.status === "GENERATING" ? { status: "IN_REVIEW" as const } : {}) } });
  await pokeWorkflow(a.siteId);
}

/** Si la generación falla del todo, el artículo vuelve a un estado editable. */
export async function generationFailed(payload: { articleId: string }, message: string) {
  const a = await db.article.findUnique({ where: { id: payload.articleId } });
  if (a?.status === "GENERATING") {
    await db.article.update({ where: { id: a.id }, data: { status: a.contentHtml ? "IN_REVIEW" : "IDEA", reviewNotes: [{ severity: "alta", quote: "", problem: `La generación no terminó: ${message}`, suggestion: "Corrige la causa y vuelve a generarlo." }] } });
    await pokeWorkflow(a.siteId);
  }
}

async function pickImage(site: Site, articleId: string, query: string, alt: string) {
  try {
    const used = new Set((await db.asset.findMany({ where: { siteId: site.id, origin: "COMMONS" }, select: { sourceUrl: true } })).map((a) => a.sourceUrl));
    const hit = (await searchCommons(query)).find((i) => !used.has(i.pageUrl));
    if (hit) {
      const asset = await createAsset(site.id, await downloadCommons(hit.url), { alt: "", origin: "COMMONS", license: hit.license, attribution: hit.attribution, sourceUrl: hit.pageUrl });
      // El texto alternativo sale del título real de la foto, no de lo que la IA imaginó.
      return { featuredAssetId: asset.id, featuredAlt: hit.title.replace(/[_-]+/g, " ").slice(0, 200) };
    }
  } catch (e) {
    if (!(e instanceof UserError)) console.error("image", e);
  }
  const asset = await createAsset(site.id, Buffer.from(coverSvg(readJson(themeSchema, site.theme, {}), articleId)), { alt: "", origin: "GENERATED" });
  return { featuredAssetId: asset.id, featuredAlt: `Ilustración abstracta para el artículo: ${alt}`.slice(0, 200) };
}

export const saveRevision = async (a: Article, reason: string) => {
  if (a.contentHtml) await db.articleRevision.create({ data: { articleId: a.id, title: a.title, contentHtml: a.contentHtml, faq: a.faq ?? [], sources: a.sources ?? [], reason } });
};

// ── Revisión editorial y publicación

export async function blockersFor(a: Article) {
  const others = await db.article.findMany({ where: { siteId: a.siteId, id: { not: a.id }, contentHtml: { not: "" }, status: { not: "ARCHIVED" } }, select: { id: true, title: true, primaryKeyword: true, contentHtml: true } });
  return qualityBlockers({ ...a, faq: readJson(faqSchema, a.faq, []), sources: readJson(sourcesSchema, a.sources, []), hasImage: !!a.featuredAssetId, imageAlt: a.featuredAlt }, others);
}

export async function approve(a: Article, userId: string) {
  if (!["IN_REVIEW", "CHANGES_REQUESTED", "IDEA"].includes(a.status)) throw new UserError("Este artículo no está pendiente de revisión.");
  const b = await blockersFor(a);
  if (b.length) throw new UserError(b.map((x) => x.message).join(" "));
  await db.article.update({ where: { id: a.id }, data: { status: "APPROVED", approvedById: userId, approvedAt: new Date() } });
  await pokeWorkflow(a.siteId);
}

export async function publishArticle(site: Site, a: Article, when: Date | null) {
  if (!LIVE.includes(a.status)) throw new UserError("Aprueba el artículo antes de publicarlo.");
  if (when && when > new Date()) {
    if (a.status === "PUBLISHED") throw new UserError("El artículo ya está publicado.");
    await db.article.update({ where: { id: a.id }, data: { status: "SCHEDULED", publishedAt: when } });
    return "scheduled" as const;
  }
  await db.article.update({ where: { id: a.id }, data: { status: "PUBLISHED", publishedAt: a.status === "PUBLISHED" ? a.publishedAt : new Date() } });
  if (site.status === "PUBLISHED") await requestPublish(site, `Artículo: ${a.title}`);
  return "published" as const;
}

/** Pasa a publicados los artículos cuya hora ha llegado y regenera sus webs. */
export async function publishDue() {
  const due = await db.article.findMany({ where: { status: "SCHEDULED", publishedAt: { lte: new Date() }, site: { status: "PUBLISHED" } }, include: { site: true } });
  for (const a of due) {
    const r = await db.article.updateMany({ where: { id: a.id, status: "SCHEDULED" }, data: { status: "PUBLISHED" } });
    if (r.count) await requestPublish(a.site, "Publicación programada");
  }
  return due.length;
}

/** Redirección 301 al cambiar la dirección de algo ya publicado. */
export async function moveUrl(siteId: string, from: string, to: string) {
  if (from === to) return;
  await db.$transaction([
    db.redirect.deleteMany({ where: { siteId, fromPath: to } }),
    db.redirect.updateMany({ where: { siteId, toPath: from }, data: { toPath: to } }),
    db.redirect.upsert({ where: { siteId_fromPath: { siteId, fromPath: from } }, create: { siteId, fromPath: from, toPath: to }, update: { toPath: to } }),
  ]);
}

export async function pokeWorkflow(siteId: string) {
  const run = await db.workflowRun.findFirst({ where: { siteId, paused: false, status: { in: ["RUNNING", "NEEDS_REVIEW", "PENDING"] } }, include: { site: { select: { workspaceId: true } } } });
  if (run) await enqueue("workflow.advance", { siteId, workspaceId: run.site.workspaceId, payload: { runId: run.id }, dedupeKey: `wf:${run.id}` });
}
