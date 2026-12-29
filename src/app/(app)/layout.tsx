import { Sidebar } from "@/components/sidebar";
import { requireSession } from "@/server/auth";
import { db } from "@/server/db";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const s = await requireSession();
  const ws = { workspaceId: s.workspace.id };
  const [sites, attention] = await Promise.all([
    db.site.findMany({ where: ws, orderBy: { updatedAt: "desc" }, take: 6, select: { id: true, name: true } }),
    db.workflowRun.count({ where: { site: ws, status: { in: ["ERROR", "NEEDS_REVIEW"] } } }),
  ]);
  return (
    <div className="lg:flex">
      <Sidebar workspace={s.workspace.name} user={s.user.name} sites={sites} attention={attention} />
      <main className="min-w-0 flex-1 px-5 py-8 lg:px-10"><div className="mx-auto max-w-6xl">{children}</div></main>
    </div>
  );
}
