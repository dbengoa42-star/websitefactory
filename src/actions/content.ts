"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Site } from "@/generated/prisma/client";
import { COUNTRIES, LANGUAGES } from "@/lib/options";
import { faqSchema, sourcesSchema, readJson } from "@/lib/site-config";
import { slugify } from "@/lib/utils";
import { action } from "@/server/action";
import { getSiteFor, type Ctx } from "@/server/auth";
import { getAI } from "@/server/ai";
import { db } from "@/server/db";
import { UserError } from "@/server/errors";
import { searchPhotos } from "@/server/integrations/photos";
import { keywordIdeas } from "@/server/integrations/dataforseo";
import { enqueue } from "@/server/jobs/queue";
import { log } from "@/server/log";
import { approve, blockersFor, draftSchema, moveUrl, planArticles, pokeWorkflow, publishArticle, requestGeneration, saveRevision } from "@/server/site/articles";
import { createAsset } from "@/server/site/assets";
import { assetFromAI, assetFromPhoto, assetSrc, illustration } from "@/server/site/photos";
import { freeSlug, slugTaken } from "@/server/site/create";
import { requestPublish } from "@/server/site/publish";
import { parseKeywordCsv, refreshMetrics, saveMetrics } from "@/server/site/research";
import { cleanHtml } from "@/server/site/sanitize";

const siteId = z.string().min(1);
const intent = z.enum(["INFORMATIONAL", "COMMERCIAL", "TRANSACTIONAL", "NAVIGATIONAL"]);
const refresh = (id: string) => revalidatePath(`/sites/${id}`, "layout");

async function getArticle(ctx: Ctx, d: { siteId: string; articleId: string }) {
  const site = await getSiteFor(ctx, d.siteId);
  const article = await db.article.findFirst({ where: { id: d.articleId, siteId: d.siteId } });
  if (!article) throw new UserError("Artículo no encontrado.");
  return { site, article };
}
const ref = z.object({ siteId, articleId: z.string() });

// ── Investigación
export const startResearch = action("EDITOR", z.object({ niche: z.string().trim().min(3, "Describe el nicho").max(300), language: z.string().refine((l) => l in LANGUAGES), country: z.string().refine((c) => c in COUNTRIES) }), async (d, ctx) => {
  await getAI(ctx.workspace.id);
  const r = await db.research.create({ data: { ...d, workspaceId: ctx.workspace.id } });
  await enqueue("research.run", { workspaceId: ctx.workspace.id, payload: { researchId: r.id }, dedupeKey: `research:${r.id}` });
  return { id: r.id };
});
export const deleteResearch = action("EDITOR", z.object({ id: z.string() }), async (d, ctx) => {
  await db.research.deleteMany({ where: { id: d.id, workspaceId: ctx.workspace.id } });
  revalidatePath("/research");
});

export const startNicheStudy = action(
  "EDITOR",
  z.object({
    interests: z.string().trim().max(600).default(""), candidates: z.string().max(2500).default("").transform((t) => [...new Set(t.split("\n").map((l) => l.trim()).filter(Boolean))]),
    language: z.string().refine((l) => l in LANGUAGES), country: z.string().refine((c) => c in COUNTRIES), avoidSensitive: z.boolean().default(true),
  }),
  async (d, ctx) => {
    if (d.candidates.length === 1) throw new UserError("Escribe al menos dos nichos para compararlos, o usa «Investigar un nicho».");
    if (d.candidates.length > 8) throw new UserError("Se pueden comparar hasta ocho nichos a la vez.");
    if (d.candidates.some((c) => c.length < 3 || c.length > 200)) throw new UserError("Cada nicho debe tener entre 3 y 200 caracteres.");
    await getAI(ctx.workspace.id);
    const r = await db.nicheStudy.create({ data: { ...d, workspaceId: ctx.workspace.id } });
    await enqueue("niches.run", { workspaceId: ctx.workspace.id, payload: { studyId: r.id }, dedupeKey: `niches:${r.id}` });
    return { id: r.id };
  },
);
export const deleteNicheStudy = action("EDITOR", z.object({ id: z.string() }), async (d, ctx) => {
  await db.nicheStudy.deleteMany({ where: { id: d.id, workspaceId: ctx.workspace.id } });
  revalidatePath("/research");
});

// ── Palabras clave
export const addKeywords = action("EDITOR", z.object({ siteId, text: z.string().trim().min(2, "Escribe al menos una palabra clave").max(20_000) }), async (d, ctx) => {
  await getSiteFor(ctx, d.siteId);
  const phrases = [...new Set(d.text.split(/\n/).map((l) => l.trim().toLowerCase()).filter((l) => l.length > 1 && l.length <= 120))].slice(0, 500);
  const r = await db.keyword.createMany({ data: phrases.map((phrase) => ({ siteId: d.siteId, phrase, source: "MANUAL" as const })), skipDuplicates: true });
  refresh(d.siteId);
  return { added: r.count };
});
export const importKeywordCsv = action("EDITOR", z.object({ siteId, file: z.instanceof(File) }), async (d, ctx) => {
  await getSiteFor(ctx, d.siteId);
  if (d.file.size > 5e6) throw new UserError("El archivo supera los 5 MB.");
  const buf = Buffer.from(await d.file.arrayBuffer());
  // Google Keyword Planner exporta en UTF-16.
  const text = buf[0] === 0xff && buf[1] === 0xfe ? buf.toString("utf16le") : buf.toString("utf8");
  const rows = parseKeywordCsv(text);
  if (!rows.length) throw new UserError("No se reconoce el formato. Hace falta una columna «Keyword» o «Palabra clave».");
  const n = await saveMetrics(d.siteId, rows, "CSV", true);
  refresh(d.siteId);
  return { added: n };
});
export const updateMetrics = action("EDITOR", z.object({ siteId }), async (d, ctx) => {
  await getSiteFor(ctx, d.siteId);
  const n = await refreshMetrics(d.siteId);
  refresh(d.siteId);
  return { updated: n };
});
export const discoverKeywords = action("EDITOR", z.object({ siteId, seed: z.string().trim().min(2).max(120) }), async (d, ctx) => {
  const s = await getSiteFor(ctx, d.siteId);
  const n = await saveMetrics(d.siteId, await keywordIdeas(ctx.workspace.id, s.language, s.country, [d.seed]), "DATAFORSEO", true);
  refresh(d.siteId);
  return { added: n };
});
export const deleteKeywords = action("EDITOR", z.object({ siteId, ids: z.array(z.string()).min(1).max(1000) }), async (d, ctx) => {
  await getSiteFor(ctx, d.siteId);
  await db.keyword.deleteMany({ where: { siteId: d.siteId, id: { in: d.ids } } });
  refresh(d.siteId);
});

// ── Artículos
export const createArticle = action("EDITOR", z.object({ siteId, title: z.string().trim().min(3, "Escribe un título").max(200), primaryKeyword: z.string().trim().toLowerCase().max(120).default(""), brief: z.string().trim().max(3000).default(""), categoryId: z.string().default(""), intent: intent.default("INFORMATIONAL") }), async ({ categoryId, ...d }, ctx) => {
  await getSiteFor(ctx, d.siteId);
  const cat = categoryId ? await db.category.findFirst({ where: { id: categoryId, siteId: d.siteId } }) : null;
  const a = await db.article.create({ data: { ...d, slug: await freeSlug(d.siteId, d.primaryKeyword || d.title), categoryId: cat?.id } });
  refresh(d.siteId);
  return { id: a.id };
});

export const saveArticle = action(
  "EDITOR",
  ref.extend({
    title: z.string().trim().min(3, "Escribe un título").max(200), slug: z.string().trim().max(80), primaryKeyword: z.string().trim().toLowerCase().max(120), secondaryKeywords: z.array(z.string().trim().max(120)).max(20), intent,
    metaTitle: z.string().trim().max(120), metaDescription: z.string().trim().max(300), excerpt: z.string().trim().max(500), contentHtml: z.string().max(400_000), faq: faqSchema, sources: sourcesSchema, brief: z.string().trim().max(3000),
    categoryId: z.string().nullable(), featuredAlt: z.string().trim().max(200), authorName: z.string().trim().max(100), plannedFor: z.coerce.date().nullable(),
  }),
  async ({ siteId: sid, articleId, categoryId, ...d }, ctx) => {
    const { site, article: a } = await getArticle(ctx, { siteId: sid, articleId });
    if (a.status === "GENERATING") throw new UserError("El artículo se está generando. Espera a que termine.");
    const slug = slugify(d.slug || d.title);
    if (await slugTaken(sid, slug, { articleId })) throw new UserError("Esa dirección ya está en uso.");
    const cat = categoryId ? await db.category.findFirst({ where: { id: categoryId, siteId: sid } }) : null;
    const contentHtml = cleanHtml(d.contentHtml);
    const changed = contentHtml !== a.contentHtml || d.title !== a.title || JSON.stringify(d.faq) !== JSON.stringify(a.faq);
    if (a.status === "PUBLISHED") {
      const b = await blockersFor({ ...a, ...d, contentHtml });
      if (b.length) throw new UserError(`El artículo está publicado y así no cumpliría los requisitos. ${b.map((x) => x.message).join(" ")}`);
    }
    if (changed) await saveRevision(a, "Edición manual");
    const status = changed && ["APPROVED", "SCHEDULED"].includes(a.status) ? "IN_REVIEW" : a.status === "IDEA" && contentHtml ? "IN_REVIEW" : a.status;
    await db.article.update({ where: { id: a.id }, data: { ...d, slug, contentHtml, categoryId: cat?.id ?? null, status, ...(changed ? { contentUpdatedAt: new Date() } : {}) } });
    if (a.slug !== slug && a.status === "PUBLISHED") await moveUrl(sid, `/${a.slug}`, `/${slug}`);
    refresh(sid);
    return { status, slug, republish: a.status === "PUBLISHED" && site.status === "PUBLISHED" };
  },
);

export const generateArticle = action("EDITOR", ref, async (d, ctx) => {
  const { site, article } = await getArticle(ctx, d);
  await requestGeneration(site, article.id);
  refresh(d.siteId);
});

export const planCalendar = action("EDITOR", z.object({ siteId, count: z.coerce.number().int().min(1).max(30) }), async (d, ctx) => {
  await getSiteFor(ctx, d.siteId);
  const ids = await planArticles(d.siteId, d.count);
  refresh(d.siteId);
  return { added: ids.length };
});

export const reviewDecision = action("EDITOR", ref.extend({ decision: z.enum(["approve", "changes", "archive", "restore"]) }), async (d, ctx) => {
  const { site, article: a } = await getArticle(ctx, d);
  if (d.decision === "approve") await approve(a, ctx.user.id);
  else if (d.decision === "changes") {
    if (a.status === "PUBLISHED" || a.status === "GENERATING") throw new UserError("No se pueden pedir cambios en este estado.");
    await db.article.update({ where: { id: a.id }, data: { status: "CHANGES_REQUESTED" } });
  } else if (d.decision === "archive") {
    await db.article.update({ where: { id: a.id }, data: { status: "ARCHIVED" } });
    if (a.status === "PUBLISHED") await requestPublish(site, `Artículo retirado: ${a.title}`);
    await pokeWorkflow(d.siteId);
  } else await db.article.update({ where: { id: a.id, status: "ARCHIVED" }, data: { status: a.contentHtml ? "IN_REVIEW" : "IDEA" } });
  await log({ action: `article.${d.decision}`, workspaceId: ctx.workspace.id, userId: ctx.user.id, siteId: d.siteId, detail: { articleId: a.id, title: a.title } });
  refresh(d.siteId);
});

export const publishArticleAction = action("EDITOR", ref.extend({ when: z.coerce.date().nullable() }), async (d, ctx) => {
  const { site, article } = await getArticle(ctx, d);
  const r = await publishArticle(site, article, d.when);
  await log({ action: `article.${r}`, workspaceId: ctx.workspace.id, userId: ctx.user.id, siteId: d.siteId, detail: { articleId: article.id, title: article.title } });
  refresh(d.siteId);
  return { result: r, siteLive: site.status === "PUBLISHED" };
});

export const resolveDraft = action("EDITOR", ref.extend({ accept: z.boolean() }), async (d, ctx) => {
  const { site, article: a } = await getArticle(ctx, d);
  const draft = draftSchema.nullable().catch(null).parse(a.pendingDraft);
  if (!draft) throw new UserError("No hay ninguna actualización pendiente.");
  const { Prisma } = await import("@/generated/prisma/client");
  if (!d.accept) await db.article.update({ where: { id: a.id }, data: { pendingDraft: Prisma.DbNull } });
  else {
    const b = await blockersFor({ ...a, ...draft });
    if (b.length) throw new UserError(b.map((x) => x.message).join(" "));
    await saveRevision(a, "Antes de aceptar la actualización");
    await db.article.update({ where: { id: a.id }, data: { ...draft, pendingDraft: Prisma.DbNull, contentUpdatedAt: new Date() } });
    if (a.status === "PUBLISHED" && site.status === "PUBLISHED") await requestPublish(site, `Actualizado: ${draft.title}`);
  }
  refresh(d.siteId);
});

export const restoreRevision = action("EDITOR", ref.extend({ revisionId: z.string() }), async (d, ctx) => {
  const { article: a } = await getArticle(ctx, d);
  const r = await db.articleRevision.findFirst({ where: { id: d.revisionId, articleId: a.id } });
  if (!r) throw new UserError("Versión no encontrada.");
  await saveRevision(a, "Antes de recuperar una versión");
  await db.article.update({ where: { id: a.id }, data: { title: r.title, contentHtml: r.contentHtml, faq: r.faq ?? [], sources: r.sources ?? [], contentUpdatedAt: new Date(), ...(["APPROVED", "SCHEDULED"].includes(a.status) ? { status: "IN_REVIEW" as const } : {}) } });
  refresh(d.siteId);
});

export const moveArticleDate = action("EDITOR", ref.extend({ date: z.coerce.date() }), async (d, ctx) => {
  const { article: a } = await getArticle(ctx, d);
  if (a.status === "PUBLISHED") throw new UserError("El artículo ya está publicado.");
  await db.article.update({ where: { id: a.id }, data: { plannedFor: d.date, ...(a.status === "SCHEDULED" ? { publishedAt: d.date } : {}) } });
  refresh(d.siteId);
});

// ── Imágenes
export const findImages = action("EDITOR", z.object({ siteId, provider: z.enum(["commons", "pexels"]), query: z.string().trim().min(2, "Escribe qué buscar").max(100) }), async (d, ctx) => {
  const site = await getSiteFor(ctx, d.siteId);
  return searchPhotos(site.workspaceId, d.provider, d.query, site.language);
});

/** De dónde sale una imagen: archivo propio, foto libre, foto generada con IA o ilustración abstracta. */
const imageChoice = z.discriminatedUnion("source", [
  z.object({ source: z.literal("upload"), file: z.instanceof(File) }),
  z.object({ source: z.literal("free"), provider: z.enum(["commons", "pexels"]), title: z.string().max(500), url: z.url(), pageUrl: z.url(), license: z.string().max(100), attribution: z.string().max(300) }),
  z.object({ source: z.literal("ai"), prompt: z.string().trim().min(5, "Describe la escena").max(1000) }),
  z.object({ source: z.literal("illustration") }),
]);
async function assetFor(site: Site, c: z.output<typeof imageChoice>, context: string) {
  if (c.source === "upload") {
    if (c.file.size > 4e6) throw new UserError("La imagen supera los 4 MB.");
    return { asset: await createAsset(site.id, Buffer.from(await c.file.arrayBuffer()), { alt: "", origin: "UPLOAD" }), alt: "" };
  }
  if (c.source === "free") return { asset: await assetFromPhoto(site.id, { ...c, thumb: "" }), alt: c.title.slice(0, 200) };
  if (c.source === "ai") return { asset: await assetFromAI(site, c.prompt, context), alt: c.prompt.slice(0, 200) };
  return { asset: await illustration(site, `${site.id}${Date.now()}`), alt: "Ilustración abstracta" };
}

export const setFeaturedImage = action("EDITOR", ref.extend({ choice: imageChoice.nullable() }), async (d, ctx) => {
  const { site, article: a } = await getArticle(ctx, d);
  const r = d.choice ? await assetFor(site, d.choice, a.title) : null;
  await db.article.update({ where: { id: a.id }, data: { featuredAssetId: r?.asset.id ?? null, featuredAlt: r?.alt ?? "" } });
  refresh(d.siteId);
  return { alt: r?.alt ?? "" };
});

/** Guarda una imagen para insertarla en el texto. El pie con la autoría lo añade la web al publicarse. */
export const addContentImage = action("EDITOR", z.object({ siteId, choice: imageChoice }), async (d, ctx) => {
  const r = await assetFor(await getSiteFor(ctx, d.siteId), d.choice, "");
  return { src: assetSrc(r.asset), alt: r.alt };
});
