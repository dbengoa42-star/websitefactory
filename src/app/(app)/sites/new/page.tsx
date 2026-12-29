import type { Metadata } from "next";
import Link from "next/link";
import { NewSiteForm } from "@/components/new-site-form";
import { Notice } from "@/components/notice";
import { PageHeader } from "@/components/ui/card";
import { COUNTRIES, LANGUAGES } from "@/lib/options";
import { requireSession } from "@/server/auth";
import { db } from "@/server/db";
import { connections } from "@/server/integrations/credentials";

export const metadata: Metadata = { title: "Crear web" };
export default async function Page({ searchParams }: { searchParams: Promise<{ research?: string; niche?: string; language?: string; country?: string }> }) {
  const s = await requireSession();
  const q = await searchParams;
  const r = q.research ? await db.research.findFirst({ where: { id: q.research, workspaceId: s.workspace.id, status: "COMPLETED" } }) : null;
  const { ai, imageAi } = await connections(s.workspace.id);
  return (
    <>
      <PageHeader title="Crear web" description="Describe el proyecto. Podrás editar todo lo que se genere antes de publicar." />
      {!ai && <Notice tone="warn" className="mb-6"><p><b>Falta conectar Claude.</b> Puedes crear la web ahora con el diseño de partida y las páginas legales, y añadir los artículos a mano. Para que la IA investigue y redacte, <Link href="/integrations" className="text-info underline">conecta tu clave</Link>.</p></Notice>}
      {r && <Notice className="mb-6"><p>Se usará la investigación «{r.niche}», sin repetirla.</p></Notice>}
      <NewSiteForm ai={ai} imageAi={imageAi} initial={{ niche: (q.niche ?? r?.niche ?? "").slice(0, 300), language: r?.language ?? (q.language && q.language in LANGUAGES ? q.language : "es"), country: r?.country ?? (q.country && q.country in COUNTRIES ? q.country : "ES"), researchId: r?.id }} />
    </>
  );
}
