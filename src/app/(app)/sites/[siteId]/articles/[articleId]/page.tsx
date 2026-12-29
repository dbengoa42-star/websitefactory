import { notFound } from "next/navigation";
import { ArticleEditor } from "@/components/article-editor";
import { AutoRefresh } from "@/components/auto-refresh";
import { faqSchema, readJson, reviewNotesSchema, sourcesSchema } from "@/lib/site-config";
import { db } from "@/server/db";
import { connections } from "@/server/integrations/credentials";
import { previewBase } from "@/server/preview";
import { blockersFor, draftSchema } from "@/server/site/articles";
import type { Variant } from "@/server/site/assets";
import { scoreArticle } from "@/server/site/seo-score";
import { sitePage } from "@/server/site-page";

export default async function Page({ params }: { params: Promise<{ siteId: string; articleId: string }> }) {
  const { siteId, articleId } = await params;
  const { s, site, canEdit } = await sitePage(siteId);
  const a = await db.article.findFirst({ where: { id: articleId, siteId: site.id }, include: { featuredAsset: true, revisions: { orderBy: { createdAt: "desc" }, take: 20, select: { id: true, reason: true, createdAt: true } } } });
  if (!a) notFound();
  const [cats, conn, blockers, busy] = await Promise.all([db.category.findMany({ where: { siteId: site.id }, orderBy: { position: "asc" }, select: { id: true, name: true } }), connections(s.workspace.id), a.contentHtml ? blockersFor(a) : [], db.job.count({ where: { siteId: site.id, dedupeKey: { startsWith: `article:${a.id}` }, status: { in: ["QUEUED", "RUNNING"] } } })]);
  // La clave de deduplicación se libera al empezar: se mira también el contenido del trabajo.
  const working = a.status === "GENERATING" || busy > 0 || (await db.job.count({ where: { siteId: site.id, status: { in: ["QUEUED", "RUNNING"] }, payload: { path: ["articleId"], equals: a.id } } })) > 0;
  const faq = readJson(faqSchema, a.faq, []), sources = readJson(sourcesSchema, a.sources, []);
  const base = previewBase(site.id);
  const widest = (a.featuredAsset?.variants as Variant[] | undefined)?.at(-1);
  return (
    <>
      <AutoRefresh active={working} />
      <ArticleEditor
        key={`${a.id}-${a.contentUpdatedAt?.getTime() ?? 0}-${a.status === "GENERATING"}`} siteId={site.id} articleId={a.id} canEdit={canEdit} photos={{ pexels: conn.pexels, ai: conn.imageAi }} ai={conn.ai} working={working} status={a.status} preview={base} categories={cats} siteLive={site.status === "PUBLISHED"}
        publishedAt={a.publishedAt?.toISOString() ?? null} aiGenerated={a.aiGenerated}
        initial={{ title: a.title, slug: a.slug, primaryKeyword: a.primaryKeyword, secondaryKeywords: a.secondaryKeywords, intent: a.intent, metaTitle: a.metaTitle, metaDescription: a.metaDescription, excerpt: a.excerpt, contentHtml: a.contentHtml, faq, sources, brief: a.brief, categoryId: a.categoryId, featuredAlt: a.featuredAlt, authorName: a.authorName, plannedFor: a.plannedFor?.toISOString().slice(0, 10) ?? null }}
        image={a.featuredAsset && widest ? { origin: a.featuredAsset.origin, src: `${base}/media/${a.featuredAsset.id}-${widest.w}.webp`, license: a.featuredAsset.license, attribution: a.featuredAsset.attribution, sourceUrl: a.featuredAsset.sourceUrl } : null}
        score={a.contentHtml ? scoreArticle({ ...a, faq, sources, hasImage: !!a.featuredAsset, imageAlt: a.featuredAlt }) : null} blockers={blockers.map((b) => b.message)}
        notes={readJson(reviewNotesSchema, a.reviewNotes, [])} draft={draftSchema.nullable().catch(null).parse(a.pendingDraft)} revisions={a.revisions.map((r) => ({ id: r.id, reason: r.reason, at: r.createdAt.toISOString() }))}
      />
    </>
  );
}
