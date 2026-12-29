import type { Metadata } from "next";
import Link from "next/link";
import { AutoRefresh } from "@/components/auto-refresh";
import { Notice } from "@/components/notice";
import { ResearchForm } from "@/components/research-form";
import { StatusBadge } from "@/components/ui/badge";
import { Card, CardHeader, Empty, PageHeader } from "@/components/ui/card";
import { Table, Td, Th, Tr } from "@/components/ui/table";
import { COUNTRIES, LANGUAGES, TASK_STATUS, type Language } from "@/lib/options";
import { formatDate } from "@/lib/utils";
import { requireSession } from "@/server/auth";
import { db } from "@/server/db";
import { connections } from "@/server/integrations/credentials";

export const metadata: Metadata = { title: "Investigación" };
export default async function Page() {
  const s = await requireSession();
  const [list, { ai }] = await Promise.all([db.research.findMany({ where: { workspaceId: s.workspace.id }, orderBy: { createdAt: "desc" }, take: 50, omit: { report: true, sources: true } }), connections(s.workspace.id)]);
  return (
    <>
      <PageHeader title="Investigación" description="Analiza un nicho antes de decidirte: subnichos, competencia, ideas de contenido y encaje con publicidad." />
      <AutoRefresh active={list.some((r) => r.status === "PENDING" || r.status === "RUNNING")} />
      <div className="grid gap-6">
        {!ai && <Notice tone="warn"><p>Para investigar hace falta <Link href="/integrations" className="text-info underline">conectar tu clave de Claude</Link>.</p></Notice>}
        <ResearchForm disabled={!ai} />
        <Card>
          <CardHeader title="Investigaciones" />
          {!list.length ? <Empty title="Todavía no hay ninguna"><p>La IA busca en la web y cita las páginas que consulta. Los volúmenes de búsqueda solo aparecen si proceden de una herramienta de datos.</p></Empty> : (
            <Table className="mt-3"><thead><tr><Th>Nicho</Th><Th>Mercado</Th><Th>Estado</Th><Th>Fecha</Th></tr></thead>
              <tbody>{list.map((r) => <Tr key={r.id}><Td><Link href={`/research/${r.id}`} className="font-medium hover:underline">{r.niche}</Link></Td><Td>{COUNTRIES[r.country]?.label}, {LANGUAGES[r.language as Language]}</Td><Td><StatusBadge status={r.status} labels={TASK_STATUS} /></Td><Td className="whitespace-nowrap text-muted-foreground">{formatDate(r.createdAt, true)}</Td></Tr>)}</tbody></Table>
          )}
        </Card>
      </div>
    </>
  );
}
