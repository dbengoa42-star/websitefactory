import { KeywordsPanel } from "@/components/keywords-panel";
import { db } from "@/server/db";
import { connections } from "@/server/integrations/credentials";
import { keywordPriority } from "@/server/site/research";
import { sitePage, type SiteParams } from "@/server/site-page";

export default async function Page({ params }: SiteParams) {
  const { s, site, canEdit } = await sitePage((await params).siteId);
  const [list, conn, used] = await Promise.all([db.keyword.findMany({ where: { siteId: site.id }, include: { cluster: { select: { name: true } } }, take: 2000 }), connections(s.workspace.id), db.article.findMany({ where: { siteId: site.id, status: { not: "ARCHIVED" } }, select: { id: true, primaryKeyword: true } })]);
  const by = new Map(used.map((a) => [a.primaryKeyword, a.id]));
  const rows = list.map((k) => { const cpc = k.cpc === null ? null : Number(k.cpc); return { id: k.id, phrase: k.phrase, intent: k.intent, cluster: k.cluster?.name ?? null, volume: k.volume, cpc, difficulty: k.difficulty, competition: k.competition, source: k.metricsSource, priority: keywordPriority({ ...k, cpc }), articleId: by.get(k.phrase) ?? null }; }).sort((a, b) => (b.priority?.value ?? -1) - (a.priority?.value ?? -1));
  return <KeywordsPanel siteId={site.id} rows={rows} canEdit={canEdit} dataProvider={conn.keywords} />;
}
