import Link from "next/link";
import { deleteCategory, deletePage } from "@/actions/sites";
import { ActionButton } from "@/components/action-button";
import { CategoryForm } from "@/components/category-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardHeader, Empty } from "@/components/ui/card";
import { Table, Td, Th, Tr } from "@/components/ui/table";
import { countWords, formatDate } from "@/lib/utils";
import { db } from "@/server/db";
import { sitePage, type SiteParams } from "@/server/site-page";

export default async function Page({ params }: SiteParams) {
  const { site, canEdit } = await sitePage((await params).siteId);
  const [pages, cats] = await Promise.all([db.page.findMany({ where: { siteId: site.id }, orderBy: { type: "asc" } }), db.category.findMany({ where: { siteId: site.id }, orderBy: { position: "asc" }, include: { _count: { select: { articles: true } } } })]);
  return (
    <div className="grid gap-6">
      <Card><CardHeader title="Páginas">{canEdit && <Button asChild size="sm"><Link href={`/sites/${site.id}/pages/new`}>Nueva página</Link></Button>}</CardHeader>
        <Table className="mt-3"><thead><tr><Th>Página</Th><Th>Dirección</Th><Th className="text-right">Palabras</Th><Th>Actualizada</Th><Th><span className="sr-only">Acciones</span></Th></tr></thead><tbody>{pages.map((p) => <Tr key={p.id}><Td><Link href={`/sites/${site.id}/pages/${p.id}`} className="font-medium hover:underline">{p.title}</Link>{!p.contentHtml && <Badge tone="warn" className="ml-2">Sin texto</Badge>}</Td><Td className="font-mono text-[13px]">/{p.slug}</Td><Td className="tabular text-right">{countWords(p.contentHtml)}</Td><Td className="whitespace-nowrap text-muted-foreground">{formatDate(p.updatedAt)}</Td><Td className="text-right">{canEdit && p.type === "CUSTOM" && <ActionButton size="sm" variant="ghost" action={deletePage.bind(null, { siteId: site.id, id: p.id })} confirm={{ title: `Borrar ${p.title}`, text: "No se puede deshacer.", label: "Borrar" }}>Borrar</ActionButton>}</Td></Tr>)}</tbody></Table>
      </Card>
      <Card><CardHeader title="Categorías" description="Forman el menú y la estructura de la web. Las que no tienen artículos no se publican.">{canEdit && <CategoryForm siteId={site.id} />}</CardHeader>
        {!cats.length ? <Empty title="Todavía no hay categorías" /> : <Table className="mt-3"><thead><tr><Th>Categoría</Th><Th>Dirección</Th><Th className="text-right">Artículos</Th><Th><span className="sr-only">Acciones</span></Th></tr></thead><tbody>{cats.map((c) => <Tr key={c.id}><Td><p className="font-medium">{c.name}</p><p className="text-[13px] text-muted-foreground">{c.description}</p></Td><Td className="font-mono text-[13px]">/c/{c.slug}</Td><Td className="tabular text-right">{c._count.articles}</Td><Td>{canEdit && <div className="flex justify-end gap-1"><CategoryForm siteId={site.id} initial={{ id: c.id, name: c.name, slug: c.slug, description: c.description }} /><ActionButton size="sm" variant="ghost" action={deleteCategory.bind(null, { siteId: site.id, id: c.id })} confirm={{ title: `Borrar ${c.name}`, text: "Sus artículos se quedan sin categoría.", label: "Borrar" }}>Borrar</ActionButton></div>}</Td></Tr>)}</tbody></Table>}
      </Card>
    </div>
  );
}
