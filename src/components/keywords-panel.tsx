"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useRef, useState } from "react";
import { addKeywords, createArticle, deleteKeywords, discoverKeywords, importKeywordCsv, updateMetrics } from "@/actions/content";
import { INTENTS } from "@/lib/options";
import { formatNumber } from "@/lib/utils";
import { ActionButton } from "./action-button";
import { Notice } from "./notice";
import { Options } from "./options";
import { Badge } from "./ui/badge";
import { Button } from "./ui/button";
import { Card, CardHeader, Empty } from "./ui/card";
import { Dialog } from "./ui/dialog";
import { Checkbox, Field, Input, Select, Textarea } from "./ui/form";
import { Table, Td, Th, Tr } from "./ui/table";
import { useAction } from "./use-action";

type Intent = "INFORMATIONAL" | "COMMERCIAL" | "TRANSACTIONAL" | "NAVIGATIONAL";
type Row = { id: string; phrase: string; intent: Intent; cluster: string | null; volume: number | null; cpc: number | null; difficulty: number | null; competition: number | null; source: string | null; priority: { value: number; basis: string } | null; articleId: string | null };
const Pending = () => <span className="text-[13px] text-muted-foreground">Pendiente</span>;

export function KeywordsPanel({ siteId, rows, canEdit, dataProvider }: { siteId: string; rows: Row[]; canEdit: boolean; dataProvider: boolean }) {
  const router = useRouter();
  const { pending, run } = useAction();
  const [q, setQ] = useState(""), [intent, setIntent] = useState(""), [cluster, setCluster] = useState(""), [sel, setSel] = useState<Set<string>>(new Set()), [open, setOpen] = useState(false), [seed, setSeed] = useState(false), [max, setMax] = useState(100);
  const file = useRef<HTMLInputElement>(null);
  const clusters = useMemo(() => [...new Set(rows.map((r) => r.cluster).filter((x): x is string => !!x))].sort(), [rows]);
  const list = rows.filter((r) => r.phrase.includes(q.toLowerCase()) && (!intent || r.intent === intent) && (!cluster || r.cluster === cluster));
  const missing = rows.filter((r) => r.volume === null).length;
  const added = (d: { added: number }) => `${formatNumber(d.added)} palabras clave guardadas`;
  return (
    <div className="grid gap-6">
      {rows.length > 0 && missing > 0 && <Notice><p>{missing === rows.length ? "Todavía no hay métricas reales." : `${formatNumber(missing)} palabras clave no tienen métricas.`} El volumen, el CPC y la dificultad se rellenan solo con DataForSEO o con un CSV importado. Mientras tanto, la prioridad es una estimación de la IA.</p></Notice>}
      <Card>
        <CardHeader title="Palabras clave" description={`${formatNumber(rows.length)} en total`}>
          {canEdit && <>
            <input ref={file} type="file" accept=".csv,.tsv,.txt" hidden aria-label="Archivo CSV" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) run(() => importKeywordCsv({ siteId, file: f }), { success: added }); }} />
            <Button size="sm" variant="outline" disabled={pending} onClick={() => file.current?.click()}>Importar CSV</Button>
            {dataProvider && <><Dialog open={seed} onOpenChange={setSeed} trigger={<Button size="sm" variant="outline">Buscar ideas</Button>} title="Buscar ideas en DataForSEO" description="Consume saldo de tu cuenta de DataForSEO."><form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); const v = String(new FormData(e.currentTarget).get("seed")); run(() => discoverKeywords({ siteId, seed: v }), { success: added, onOk: () => setSeed(false) }); }}><Field label="Término de partida">{(p) => <Input {...p} name="seed" required minLength={2} />}</Field><Button type="submit" disabled={pending}>Buscar</Button></form></Dialog>
              {rows.length > 0 && <ActionButton size="sm" variant="outline" action={() => updateMetrics({ siteId })} success="Métricas actualizadas" confirm={{ title: "Actualizar métricas", text: `Se consultarán hasta ${Math.min(rows.length, 700)} palabras clave. Consume saldo de tu cuenta de DataForSEO.`, label: "Actualizar" }}>Actualizar métricas</ActionButton>}</>}
            <Dialog open={open} onOpenChange={setOpen} trigger={<Button size="sm">Añadir</Button>} title="Añadir palabras clave"><form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); const t = String(new FormData(e.currentTarget).get("text")); run(() => addKeywords({ siteId, text: t }), { success: added, onOk: () => setOpen(false) }); }}><Field label="Una por línea">{(p) => <Textarea {...p} name="text" required className="min-h-40" />}</Field><Button type="submit" disabled={pending}>Añadir</Button></form></Dialog>
          </>}
        </CardHeader>
        {!rows.length ? <Empty title="Todavía no hay palabras clave"><p>Se añaden al investigar el nicho, al importar un CSV o escribiéndolas a mano.</p></Empty> : <>
          <div className="flex flex-wrap gap-3 px-5 py-4">
            <Input aria-label="Buscar" placeholder="Buscar" className="w-56" value={q} onChange={(e) => setQ(e.target.value)} />
            <Select aria-label="Intención" className="w-44" value={intent} onChange={(e) => setIntent(e.target.value)}><option value="">Toda intención</option><Options of={INTENTS} /></Select>
            {clusters.length > 0 && <Select aria-label="Grupo" className="w-56" value={cluster} onChange={(e) => setCluster(e.target.value)}><option value="">Todos los grupos</option>{clusters.map((c) => <option key={c}>{c}</option>)}</Select>}
            {sel.size > 0 && <ActionButton variant="danger" action={async () => { const r = await deleteKeywords({ siteId, ids: [...sel] }); if (r.ok) setSel(new Set()); return r; }} success="Palabras clave borradas">Borrar {sel.size}</ActionButton>}
          </div>
          <Table>
            <thead><tr>{canEdit && <Th className="pr-0"><Checkbox aria-label="Seleccionar todas" checked={list.length > 0 && list.every((r) => sel.has(r.id))} onCheckedChange={(v) => setSel(new Set(v ? list.map((r) => r.id) : []))} /></Th>}<Th>Palabra clave</Th><Th>Intención</Th><Th>Prioridad</Th><Th className="text-right">Volumen</Th><Th className="text-right">CPC</Th><Th className="text-right">Dificultad</Th><Th><span className="sr-only">Artículo</span></Th></tr></thead>
            <tbody>{list.slice(0, max).map((r) => (
              <Tr key={r.id}>
                {canEdit && <Td className="pr-0"><Checkbox aria-label={`Seleccionar ${r.phrase}`} checked={sel.has(r.id)} onCheckedChange={(v) => { const n = new Set(sel); if (v) n.add(r.id); else n.delete(r.id); setSel(n); }} /></Td>}
                <Td className="min-w-52"><p className="font-medium">{r.phrase}</p>{r.cluster && <p className="text-[13px] text-muted-foreground">{r.cluster}</p>}</Td>
                <Td>{INTENTS[r.intent]}</Td>
                <Td>{r.priority ? <span className="whitespace-nowrap"><span className="tabular font-medium">{r.priority.value}</span> <Badge tone={r.priority.basis === "datos" ? "good" : "neutral"}>{r.priority.basis}</Badge></span> : <Pending />}</Td>
                <Td className="tabular text-right">{r.volume === null ? <Pending /> : formatNumber(r.volume)}</Td>
                <Td className="tabular text-right">{r.cpc === null ? <Pending /> : r.cpc.toLocaleString("es-ES", { minimumFractionDigits: 2 })}</Td>
                <Td className="tabular text-right">{r.difficulty === null ? <Pending /> : `${r.difficulty}/100`}</Td>
                <Td className="whitespace-nowrap">{r.articleId ? <Link href={`/sites/${siteId}/articles/${r.articleId}`} className="text-info hover:underline">Ver artículo</Link> : canEdit && <Button variant="link" size="link" disabled={pending} onClick={() => run(() => createArticle({ siteId, title: r.phrase[0]!.toUpperCase() + r.phrase.slice(1), primaryKeyword: r.phrase, intent: r.intent }), { onOk: (d) => router.push(`/sites/${siteId}/articles/${d.id}`) })}>Crear artículo</Button>}</Td>
              </Tr>
            ))}</tbody>
          </Table>
          {!list.length && <Empty title="Ninguna coincide con el filtro" />}
          {list.length > max && <div className="p-4 text-center"><Button variant="outline" size="sm" onClick={() => setMax(max + 200)}>Ver más</Button></div>}
        </>}
      </Card>
      {rows.some((r) => r.source === "DATAFORSEO") && <p className="text-[13px] text-muted-foreground">El CPC de DataForSEO está en dólares. El de los CSV, en la moneda del archivo.</p>}
    </div>
  );
}
