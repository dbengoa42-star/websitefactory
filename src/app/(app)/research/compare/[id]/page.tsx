import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { z } from "zod";
import { deleteNicheStudy } from "@/actions/content";
import { ActionButton } from "@/components/action-button";
import { AutoRefresh } from "@/components/auto-refresh";
import { Notice } from "@/components/notice";
import { ResearchNicheButton } from "@/components/research-form";
import { ScoreBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, Empty, PageHeader } from "@/components/ui/card";
import { Table, Td, Th, Tr } from "@/components/ui/table";
import { NICHE_CRITERIA, rankNiches, studyTitle } from "@/lib/niche-score";
import { COUNTRIES, LANGUAGES, type Language } from "@/lib/options";
import { readJson, sourcesSchema } from "@/lib/site-config";
import { formatMoney } from "@/lib/utils";
import { nicheStudySchema } from "@/server/ai/schemas";
import { requireSession } from "@/server/auth";
import { db } from "@/server/db";
import { connections } from "@/server/integrations/credentials";

export const metadata: Metadata = { title: "Comparación de nichos" };
const safe = (u: string) => (/^https?:\/\//.test(u) ? u : "#");
const metricsSchema = z.array(z.object({ phrase: z.string(), volume: z.number().nullable(), cpc: z.number().nullable(), difficulty: z.number().nullable() }));
const num = new Intl.NumberFormat("es-ES");

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const s = await requireSession();
  const r = await db.nicheStudy.findFirst({ where: { id: (await params).id, workspaceId: s.workspace.id } });
  if (!r) notFound();
  const { keywords } = await connections(s.workspace.id);
  const working = r.status === "PENDING" || r.status === "RUNNING";
  const report = r.report ? nicheStudySchema.safeParse(r.report).data : undefined;
  const { list, withData } = rankNiches(report?.niches ?? [], readJson(metricsSchema, r.metrics, []));
  const anyData = list.some((x) => x.metrics);
  const sources = readJson(sourcesSchema, r.sources, []);
  const create = (name: string) => `/sites/new?${new URLSearchParams({ niche: name, language: r.language, country: r.country })}`;
  async function remove() { "use server"; const x = await deleteNicheStudy({ id: r!.id }); if (x.ok) redirect("/research"); return x; }
  return (
    <>
      <AutoRefresh active={working} />
      <PageHeader title={studyTitle(r)} description={`${COUNTRIES[r.country]?.label}, ${LANGUAGES[r.language as Language]}`}>
        <ActionButton variant="outline" action={remove} confirm={{ title: "Borrar comparación", text: "Las investigaciones y las webs creadas a partir de ella no cambian.", label: "Borrar" }}>Borrar</ActionButton>
      </PageHeader>
      {working && <Card><Empty title="Estudiando los nichos"><p>La IA está consultando la web. Suele tardar unos minutos y puedes salir de esta pantalla.</p></Empty></Card>}
      {r.status === "ERROR" && <Notice tone="bad"><p>{r.error ?? "El estudio no ha terminado."}</p></Notice>}
      {report && (
        <div className="grid gap-6">
          <Card><CardHeader title="Conclusión" /><CardBody><p className="max-w-prose">{report.overview}</p></CardBody></Card>
          <Card>
            <CardHeader title="Comparación" description={withData ? "La puntuación usa el volumen, la dificultad y el CPC de DataForSEO, y la valoración de la IA en lo demás." : "Puntuación estimada por la IA a partir de lo que ha visto en la web. No son datos de búsquedas ni una previsión de ingresos."} />
            <Table className="mt-3">
              <thead><tr><Th>Nicho</Th><Th>{withData ? "Puntuación" : "Puntuación estimada"}</Th>{NICHE_CRITERIA.map((c) => <Th key={c.key}>{c.label}</Th>)}{anyData && <><Th>Búsquedas al mes</Th><Th>CPC</Th><Th>Dificultad</Th></>}</tr></thead>
              <tbody>{list.map(({ niche: n, score, metrics: m }, i) => (
                <Tr key={n.name}>
                  <Td className="min-w-52"><a href={`#n${i}`} className="font-medium hover:underline">{n.name}</a></Td><Td><ScoreBadge score={score} /></Td>
                  {NICHE_CRITERIA.map((c) => <Td key={c.key} className="tabular whitespace-nowrap">{n[c.key]}/5</Td>)}
                  {anyData && <><Td className="tabular">{m ? num.format(m.volume) : "Sin datos"}</Td><Td className="tabular whitespace-nowrap">{m?.cpc == null ? "Sin datos" : formatMoney(m.cpc, "USD")}</Td><Td className="tabular whitespace-nowrap">{m?.difficulty == null ? "Sin datos" : `${m.difficulty}/100`}</Td></>}
                </Tr>
              ))}</tbody>
            </Table>
            <CardBody><p className="text-[13px] text-muted-foreground">
              En todos los criterios, más es mejor. Pesos: {NICHE_CRITERIA.map((c) => `${c.label.toLowerCase()} ${c.weight} %`).join(", ")}. Seguridad mide el riesgo con las políticas de anuncios.
              {anyData ? " Las búsquedas son la suma de los ejemplos de cada nicho, no el total del tema." : keywords ? " DataForSEO no ha devuelto datos para estas búsquedas." : <> Para puntuar con volúmenes reales, <Link href="/integrations" className="text-info hover:underline">conecta DataForSEO</Link> y repite el estudio.</>}
              {anyData && !withData && " Faltan datos de algún nicho, así que la puntuación de todos es la estimada."}
            </p></CardBody>
          </Card>
          {list.map(({ niche: n, score }, i) => (
            <Card key={n.name} id={`n${i}`} className="scroll-mt-20">
              <CardHeader title={`${i + 1}. ${n.name}`} description={n.description}><ScoreBadge score={score} /></CardHeader>
              <CardBody className="grid gap-5">
                <dl className="grid gap-x-8 gap-y-3 lg:grid-cols-2">
                  {NICHE_CRITERIA.map((c) => <div key={c.key}><dt className="font-medium">{c.label} <span className="tabular font-normal text-muted-foreground">{n[c.key]}/5</span></dt><dd className="text-muted-foreground">{n[`${c.key}Reason`]}</dd></div>)}
                  <div><dt className="font-medium">Público</dt><dd className="text-muted-foreground">{n.audience}</dd></div>
                  <div><dt className="font-medium">Temporada</dt><dd className="text-muted-foreground">{n.seasonality}</dd></div>
                </dl>
                <div className="grid gap-6 border-t pt-5 lg:grid-cols-3">
                  <div><h3 className="mb-1.5 font-medium">Primeros artículos</h3><ul className="grid list-disc gap-1 pl-4">{n.firstArticles.map((t) => <li key={t}>{t}</li>)}</ul></div>
                  <div><h3 className="mb-1.5 font-medium">Búsquedas de ejemplo</h3><ul className="grid list-disc gap-1 pl-4">{n.keywords.map((k) => <li key={k}>{k}</li>)}</ul></div>
                  <div><h3 className="mb-1.5 font-medium">Webs que ya lo cubren</h3>{n.competitors.length ? <ul className="grid gap-1">{n.competitors.map((c) => <li key={c.url}><a href={safe(c.url)} target="_blank" rel="noopener noreferrer" className="text-info hover:underline">{c.name}</a></li>)}</ul> : <p className="text-muted-foreground">Ninguna confirmada en la búsqueda.</p>}</div>
                </div>
                <div className="flex flex-wrap gap-2"><ResearchNicheButton niche={n.name} language={r.language} country={r.country} /><Button asChild size="sm"><Link href={create(n.name)}>Crear web</Link></Button></div>
              </CardBody>
            </Card>
          ))}
          {sources.length > 0 && <Card><CardHeader title="Páginas consultadas" /><CardBody><ul className="grid gap-1.5 sm:grid-cols-2">{sources.map((x) => <li key={x.url} className="truncate"><a href={safe(x.url)} target="_blank" rel="noopener noreferrer" className="text-info hover:underline">{x.title}</a></li>)}</ul></CardBody></Card>}
        </div>
      )}
    </>
  );
}
