import type { Metadata } from "next";
import { InviteForm, MemberControls, WorkspaceForm } from "@/components/settings-forms";
import { Card, CardBody, CardHeader, Empty, PageHeader } from "@/components/ui/card";
import { Table, Td, Th, Tr } from "@/components/ui/table";
import { ROLES } from "@/lib/options";
import { formatDate, formatMoney } from "@/lib/utils";
import { hasRole, requireSession } from "@/server/auth";
import { db } from "@/server/db";
import { monthSpend } from "@/server/ai/usage";

export const metadata: Metadata = { title: "Ajustes" };
const TASKS: Record<string, string> = { research: "Investigación de nichos", blueprint: "Arquitectura y diseño", pages: "Páginas", plan: "Calendario editorial", "article.research": "Documentación de artículos", "article.write": "Redacción", "article.review": "Revisión asistida" };
const ACTIONS: Record<string, string> = { "site.created": "Web creada", "site.deleted": "Web borrada", "site.online": "Web activada", "site.offline": "Web despublicada", "site.publish.requested": "Publicación solicitada", "site.published": "Web publicada", "site.rollback": "Versión anterior recuperada", "legal.reviewed": "Textos legales confirmados", "ads.updated": "Anuncios actualizados", "backup.restored": "Copia restaurada", "backup.imported": "Copia importada", "domain.added": "Dominio añadido", "workspace.updated": "Ajustes cambiados", "integration.connected": "Integración conectada", "integration.disconnected": "Integración desconectada", "member.invited": "Invitación creada", "member.role": "Rol cambiado", "member.removed": "Miembro retirado", "auth.invite.accepted": "Miembro incorporado", "auth.login": "Inicio de sesión", "auth.register": "Cuenta creada", "action.error": "Error interno", "google.sync.partial": "Métricas de Google incompletas", "article.approve": "Artículo aprobado", "article.changes": "Cambios pedidos", "article.archive": "Artículo archivado", "article.restore": "Artículo recuperado", "article.published": "Artículo publicado", "article.scheduled": "Artículo programado" };

export default async function Page() {
  const s = await requireSession();
  const ws = s.workspace;
  const admin = hasRole(s.role, "ADMIN"), owner = hasRole(s.role, "OWNER");
  const month = new Date(); month.setUTCDate(1); month.setUTCHours(0, 0, 0, 0);
  const [members, spend, usage, logs] = await Promise.all([
    db.membership.findMany({ where: { workspaceId: ws.id }, include: { user: { select: { id: true, name: true, email: true } } }, orderBy: { role: "asc" } }),
    monthSpend(ws.id),
    db.aiUsage.groupBy({ by: ["task"], where: { workspaceId: ws.id, createdAt: { gte: month } }, _sum: { costUsd: true, inputTokens: true, outputTokens: true }, _count: true }),
    admin ? db.auditLog.findMany({ where: { workspaceId: ws.id }, orderBy: { createdAt: "desc" }, take: 40 }) : [],
  ]);
  const who = new Map(members.map((m) => [m.user.id, m.user.name]));
  const budget = Number(ws.monthlyAiBudgetUsd);
  return (
    <>
      <PageHeader title="Ajustes" />
      <div className="grid gap-6">
        <Card><CardHeader title="Espacio de trabajo" /><CardBody><WorkspaceForm disabled={!admin} initial={{ name: ws.name, aiModel: ws.aiModel, monthlyAiBudgetUsd: budget, dailyArticleLimit: ws.dailyArticleLimit }} /></CardBody></Card>
        <Card>
          <CardHeader title="Gasto de IA este mes" description="Calculado con los tokens que devuelve la API y los precios públicos. La factura de Anthropic es la referencia." />
          <CardBody className="grid gap-3"><p><span className="text-2xl font-semibold">{formatMoney(spend)}</span> <span className="text-muted-foreground">de {formatMoney(budget)}</span></p><progress className="h-2 w-full accent-[var(--ring)]" value={Math.min(spend, budget)} max={budget || 1} aria-label="Presupuesto consumido" /></CardBody>
          {usage.length > 0 && <Table><thead><tr><Th>Uso</Th><Th className="text-right">Llamadas</Th><Th className="text-right">Coste</Th></tr></thead><tbody>{usage.map((u) => <Tr key={u.task}><Td>{TASKS[u.task] ?? u.task}</Td><Td className="tabular text-right">{u._count}</Td><Td className="tabular text-right">{formatMoney(Number(u._sum.costUsd ?? 0))}</Td></Tr>)}</tbody></Table>}
        </Card>
        <Card>
          <CardHeader title="Equipo" />
          <Table className="mt-3"><thead><tr><Th>Persona</Th><Th>Rol</Th><Th><span className="sr-only">Acciones</span></Th></tr></thead><tbody>{members.map((m) => <Tr key={m.id}><Td><p className="font-medium">{m.user.name}</p><p className="text-[13px] text-muted-foreground">{m.user.email}</p></Td><Td>{owner && m.role !== "OWNER" ? <MemberControls id={m.id} role={m.role} /> : ROLES[m.role]}</Td><Td /></Tr>)}</tbody></Table>
          {admin && <CardBody className="border-t"><InviteForm owner={owner} /></CardBody>}
        </Card>
        {admin && <Card><CardHeader title="Actividad" />{!logs.length ? <Empty title="Sin actividad todavía" /> : <Table className="mt-3"><thead><tr><Th>Acción</Th><Th>Persona</Th><Th>Fecha</Th></tr></thead><tbody>{logs.map((l) => { const d = l.detail as { name?: string; title?: string; host?: string }; return <Tr key={l.id}><Td>{ACTIONS[l.action] ?? l.action}{(d.name ?? d.title ?? d.host) && <span className="text-muted-foreground">: {d.name ?? d.title ?? d.host}</span>}</Td><Td>{(l.userId && who.get(l.userId)) ?? "Sistema"}</Td><Td className="whitespace-nowrap text-muted-foreground">{formatDate(l.createdAt, true)}</Td></Tr>; })}</tbody></Table>}</Card>}
      </div>
    </>
  );
}
