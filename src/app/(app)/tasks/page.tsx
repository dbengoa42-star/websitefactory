import type { Metadata } from "next";
import Link from "next/link";
import { AutoRefresh } from "@/components/auto-refresh";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Card, CardHeader, Empty, PageHeader } from "@/components/ui/card";
import { Table, Td, Th, Tr } from "@/components/ui/table";
import { RetryJob, WorkflowControls } from "@/components/workflow-controls";
import { TASK_STATUS } from "@/lib/options";
import { formatDate } from "@/lib/utils";
import { STEPS } from "@/lib/workflow";
import { hasRole, requireSession } from "@/server/auth";
import { db } from "@/server/db";

export const metadata: Metadata = { title: "Tareas" };
const JOBS: Record<string, string> = { "workflow.advance": "Avanzar el proceso de creación", "research.run": "Investigar nicho", "article.research": "Documentar artículo", "article.write": "Redactar artículo", "article.review": "Revisar artículo", "site.publish": "Publicar web", "google.sync": "Actualizar métricas de Google", "google.sitemap": "Enviar sitemap a Google", "site.backup": "Copia de seguridad" };
const JOB_STATUS = { QUEUED: "En cola", RUNNING: "En proceso", DONE: "Completado", FAILED: "Error", CANCELLED: "Cancelado" };

export default async function Page() {
  const s = await requireSession();
  const edit = hasRole(s.role, "EDITOR");
  const [runs, jobs] = await Promise.all([
    db.workflowRun.findMany({ where: { site: { workspaceId: s.workspace.id } }, orderBy: { updatedAt: "desc" }, take: 30, include: { site: { select: { name: true } }, steps: { orderBy: { position: "asc" } } } }),
    db.job.findMany({ where: { workspaceId: s.workspace.id }, orderBy: { createdAt: "desc" }, take: 50 }),
  ]);
  const names = new Map((await db.site.findMany({ where: { workspaceId: s.workspace.id }, select: { id: true, name: true } })).map((x) => [x.id, x.name]));
  return (
    <>
      <PageHeader title="Tareas" description="Procesos de creación y trabajos en segundo plano." />
      <AutoRefresh active={jobs.some((j) => j.status === "QUEUED" || j.status === "RUNNING")} />
      <div className="grid gap-6">
        <Card>
          <CardHeader title="Procesos de creación" />
          {!runs.length ? <Empty title="Ningún proceso en marcha"><p>Aparecerán aquí al crear una web de forma automática.</p></Empty> : (
            <Table className="mt-3"><thead><tr><Th>Web</Th><Th>Paso</Th><Th>Estado</Th><Th>Progreso</Th><Th><span className="sr-only">Acciones</span></Th></tr></thead>
              <tbody>{runs.map((r) => {
                const done = r.steps.filter((x) => x.status === "COMPLETED").length;
                const cur = r.steps.find((x) => x.status !== "COMPLETED");
                return (
                  <Tr key={r.id}>
                    <Td><Link href={`/sites/${r.siteId}`} className="font-medium hover:underline">{r.site.name}</Link></Td>
                    <Td className="max-w-md"><p>{cur ? STEPS.find((x) => x.key === cur.key)?.label : "Terminado"}</p>{cur?.message && <p className="text-[13px] text-muted-foreground">{cur.message}</p>}</Td>
                    <Td>{r.paused ? <Badge>En pausa</Badge> : <StatusBadge status={r.status} labels={TASK_STATUS} />}</Td>
                    <Td><div className="flex items-center gap-2"><progress className="h-1.5 w-24 accent-[var(--ring)]" value={done} max={r.steps.length} aria-label="Pasos completados" /><span className="tabular text-[13px]">{done}/{r.steps.length}</span></div></Td>
                    <Td><div className="flex justify-end gap-2">{edit && <WorkflowControls runId={r.id} status={r.status} paused={r.paused} />}</div></Td>
                  </Tr>
                );
              })}</tbody></Table>
          )}
        </Card>
        <Card>
          <CardHeader title="Trabajos recientes" />
          {!jobs.length ? <Empty title="Sin trabajos todavía" /> : (
            <Table className="mt-3"><thead><tr><Th>Trabajo</Th><Th>Web</Th><Th>Estado</Th><Th>Intentos</Th><Th>Creado</Th><Th><span className="sr-only">Acciones</span></Th></tr></thead>
              <tbody>{jobs.map((j) => (
                <Tr key={j.id}><Td className="max-w-md"><p>{JOBS[j.type] ?? j.type}</p>{j.lastError && j.status !== "DONE" && <p className="text-[13px] text-bad">{j.lastError}</p>}</Td><Td>{(j.siteId && names.get(j.siteId)) || "—"}</Td><Td><StatusBadge status={j.status} labels={JOB_STATUS} /></Td><Td className="tabular">{j.attempts}/{j.maxAttempts}</Td><Td className="whitespace-nowrap text-muted-foreground">{formatDate(j.createdAt, true)}</Td><Td>{edit && j.status === "FAILED" && !j.type.startsWith("article.") && j.type !== "workflow.advance" && <RetryJob jobId={j.id} />}</Td></Tr>
              ))}</tbody></Table>
          )}
        </Card>
      </div>
    </>
  );
}
