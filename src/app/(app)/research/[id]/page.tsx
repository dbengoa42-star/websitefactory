import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { deleteResearch } from "@/actions/content";
import { ActionButton } from "@/components/action-button";
import { AutoRefresh } from "@/components/auto-refresh";
import { Notice } from "@/components/notice";
import { Badge, type Tone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, Empty, PageHeader } from "@/components/ui/card";
import { Table, Td, Th, Tr } from "@/components/ui/table";
import { COUNTRIES, INTENTS, LANGUAGES, type Language } from "@/lib/options";
import { readJson, sourcesSchema } from "@/lib/site-config";
import { nicheReportSchema } from "@/server/ai/schemas";
import { requireSession } from "@/server/auth";
import { db } from "@/server/db";

export const metadata: Metadata = { title: "Investigación de nicho" };
const LEVEL: Record<string, Tone> = { alta: "good", media: "warn", baja: "neutral" };
const safe = (u: string) => (/^https?:\/\//.test(u) ? u : "#");

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireSession();
  const r = await db.research.findFirst({ where: { id: (await params).id, workspaceId: s.workspace.id } });
  if (!r) notFound();
  const working = r.status === "PENDING" || r.status === "RUNNING";
  const report = r.report ? nicheReportSchema.safeParse(r.report).data : undefined;
  const sources = readJson(sourcesSchema, r.sources, []);
  async function remove() { "use server"; const x = await deleteResearch({ id: r!.id }); if (x.ok) redirect("/research"); return x; }
  return (
    <>
      <AutoRefresh active={working} />
      <PageHeader title={r.niche} description={`${COUNTRIES[r.country]?.label}, ${LANGUAGES[r.language as Language]}`}>
        <ActionButton variant="outline" action={remove} confirm={{ title: "Borrar investigación", text: "Las webs creadas a partir de ella no cambian.", label: "Borrar" }}>Borrar</ActionButton>
        {report && <Button asChild><Link href={`/sites/new?research=${r.id}`}>Crear web con este nicho</Link></Button>}
      </PageHeader>
      {working && <Card><Empty title="Investigando el nicho"><p>La IA está consultando la web. Suele tardar unos minutos y puedes salir de esta pantalla.</p></Empty></Card>}
      {r.status === "ERROR" && <Notice tone="bad"><p>{r.error ?? "La investigación no ha terminado."}</p></Notice>}
      {report && (
        <div className="grid gap-6">
          <Notice><p>Análisis cualitativo de la IA a partir de búsquedas web. El potencial es una estimación, no un dato: los volúmenes, el CPC y la competencia se consultan en cada web con DataForSEO o un CSV.</p></Notice>
          <div className="grid gap-6 lg:grid-cols-2">
            <Card><CardHeader title="Diagnóstico" /><CardBody className="grid gap-3"><p>{report.summary}</p><p className="text-muted-foreground"><b className="font-medium text-foreground">Público:</b> {report.audience}</p></CardBody></Card>
            <Card><CardHeader title="Encaje con publicidad"><Badge tone={LEVEL[report.monetization.adFit]}>{report.monetization.adFit}, estimado</Badge></CardHeader><CardBody className="grid gap-3"><p>{report.monetization.assessment}</p><p className="text-muted-foreground"><b className="font-medium text-foreground">Estacionalidad:</b> {report.monetization.seasonality}</p>
              {report.monetization.policyRisks.length > 0 && <Notice tone="warn"><p className="font-medium">Riesgos con las políticas de anuncios</p><ul className="list-disc pl-4">{report.monetization.policyRisks.map((x) => <li key={x}>{x}</li>)}</ul></Notice>}</CardBody></Card>
          </div>
          <Card><CardHeader title="Subnichos" /><Table className="mt-3"><thead><tr><Th>Subnicho</Th><Th>Oportunidad estimada</Th><Th>Motivo</Th><Th><span className="sr-only">Acciones</span></Th></tr></thead><tbody>{report.subniches.map((x) => <Tr key={x.name}><Td className="min-w-52"><p className="font-medium">{x.name}</p><p className="text-[13px] text-muted-foreground">{x.description}</p></Td><Td><Badge tone={LEVEL[x.opportunity]}>{x.opportunity}</Badge></Td><Td className="min-w-64">{x.reason}</Td><Td><Button asChild variant="link" size="link"><Link href={`/sites/new?niche=${encodeURIComponent(`${r.niche}: ${x.name}`)}`}>Crear web</Link></Button></Td></Tr>)}</tbody></Table></Card>
          <Card><CardHeader title="Grupos de contenido" description="Palabras clave agrupadas por tema e ideas de artículos." /><CardBody className="grid gap-3">
            {report.clusters.map((c) => (
              <details key={c.name} className="rounded-md border">
                <summary className="px-4 py-3 font-medium">{c.name} <span className="font-normal text-muted-foreground">({c.keywords.length} palabras clave, {c.articleIdeas.length} ideas)</span></summary>
                <div className="grid gap-6 border-t p-4 lg:grid-cols-2">
                  <ul className="grid content-start gap-1.5">{c.keywords.map((k) => <li key={k.phrase} className="flex items-baseline justify-between gap-3"><span>{k.phrase}</span><span className="whitespace-nowrap text-[13px] text-muted-foreground">{INTENTS[k.intent]}, potencial {k.potential}/5</span></li>)}</ul>
                  <ul className="grid content-start gap-3">{c.articleIdeas.map((a) => <li key={a.title}><p className="font-medium">{a.title}</p><p className="text-[13px] text-muted-foreground">{a.angle}</p></li>)}</ul>
                </div>
              </details>
            ))}
          </CardBody></Card>
          <div className="grid gap-6 lg:grid-cols-2">
            <Card><CardHeader title="Lo que falta en las webs actuales" /><CardBody><ul className="grid list-disc gap-1.5 pl-4">{report.contentGaps.map((g) => <li key={g}>{g}</li>)}</ul></CardBody></Card>
            <Card><CardHeader title="Webs que ya cubren el tema" /><CardBody><ul className="grid gap-3">{report.competitors.map((c) => <li key={c.url}><a href={safe(c.url)} target="_blank" rel="noopener noreferrer" className="font-medium text-info hover:underline">{c.name}</a><p className="text-[13px] text-muted-foreground">{c.note}</p></li>)}</ul></CardBody></Card>
          </div>
          <Card><CardHeader title="Páginas consultadas" /><CardBody><ul className="grid gap-1.5 sm:grid-cols-2">{sources.map((x) => <li key={x.url} className="truncate"><a href={safe(x.url)} target="_blank" rel="noopener noreferrer" className="text-info hover:underline">{x.title}</a></li>)}</ul></CardBody></Card>
        </div>
      )}
    </>
  );
}
