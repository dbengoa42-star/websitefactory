import Link from "next/link";
import { AutoRefresh } from "@/components/auto-refresh";
import { NewArticle, PlanButton } from "@/components/article-forms";
import { ScoreBadge, StatusBadge } from "@/components/ui/badge";
import { Card, CardHeader, Empty } from "@/components/ui/card";
import { Table, Td, Th, Tr } from "@/components/ui/table";
import { ARTICLE_STATUS } from "@/lib/options";
import { cn, countWords, formatDate } from "@/lib/utils";
import { db } from "@/server/db";
import { connections } from "@/server/integrations/credentials";
import { siteHealth } from "@/server/site/compliance";
import { sitePage, type SiteParams } from "@/server/site-page";

export default async function Page({ params, searchParams }: SiteParams & { searchParams: Promise<{ estado?: string }> }) {
  const { s, site, canEdit } = await sitePage((await params).siteId);
  const st = (await searchParams).estado;
  const [all, cats, health, conn] = await Promise.all([db.article.findMany({ where: { siteId: site.id }, include: { category: { select: { name: true } } }, orderBy: { updatedAt: "desc" } }), db.category.findMany({ where: { siteId: site.id }, orderBy: { position: "asc" }, select: { id: true, name: true } }), siteHealth(site.id), connections(s.workspace.id)]);
  const count = (k: string) => all.filter((a) => a.status === k).length;
  const list = all.filter((a) => (st ? a.status === st : a.status !== "ARCHIVED"));
  const chip = (href: string, on: boolean, label: string, n: number) => <Link key={label} href={href} aria-current={on ? "true" : undefined} className={cn("whitespace-nowrap rounded-full border px-3 py-1 text-[13px]", on ? "border-foreground bg-primary text-primary-foreground" : "bg-card text-muted-foreground hover:text-foreground")}>{label} {n}</Link>;
  return (
    <Card>
      <AutoRefresh active={count("GENERATING") > 0} />
      <CardHeader title="Artículos" description="Nada se publica sin que lo apruebes.">{canEdit && <>{conn.ai && <PlanButton siteId={site.id} />}<NewArticle siteId={site.id} categories={cats} /></>}</CardHeader>
      {!all.length ? <Empty title="Todavía no hay artículos"><p>{conn.ai ? "Crea uno o pide ideas a la IA a partir de tus palabras clave." : "Crea uno y escríbelo a mano, o conecta Claude para generar borradores."}</p></Empty> : <>
        <div className="flex gap-2 overflow-x-auto px-5 py-4">{chip(`/sites/${site.id}/articles`, !st, "Todos", all.length - count("ARCHIVED"))}{Object.keys(ARTICLE_STATUS).filter((k) => count(k)).map((k) => chip(`/sites/${site.id}/articles?estado=${k}`, st === k, ARTICLE_STATUS[k]!, count(k)))}</div>
        <Table><thead><tr><Th>Artículo</Th><Th>Estado</Th><Th>SEO Score</Th><Th className="text-right">Palabras</Th><Th>Fecha</Th></tr></thead>
          <tbody>{list.map((a) => <Tr key={a.id}><Td className="min-w-64"><Link href={`/sites/${site.id}/articles/${a.id}`} className="font-medium hover:underline">{a.title}</Link><p className="text-[13px] text-muted-foreground">{[a.category?.name, a.primaryKeyword].filter(Boolean).join(", ")}</p></Td><Td><StatusBadge status={a.status} labels={ARTICLE_STATUS} />{a.pendingDraft && <p className="mt-1 text-[13px] text-warn">Actualización por aceptar</p>}</Td><Td><ScoreBadge score={health.articleScores.get(a.id)?.score} /></Td><Td className="tabular text-right">{countWords(a.contentHtml) || "—"}</Td><Td className="whitespace-nowrap text-muted-foreground">{a.publishedAt ? formatDate(a.publishedAt) : a.plannedFor ? `Previsto: ${formatDate(a.plannedFor)}` : "—"}</Td></Tr>)}</tbody></Table>
        {!list.length && <Empty title="Ninguno en este estado" />}
      </>}
    </Card>
  );
}
