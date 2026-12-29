import { notFound } from "next/navigation";
import { PageEditor } from "@/components/page-editor";
import { db } from "@/server/db";
import { previewBase } from "@/server/preview";
import { sitePage } from "@/server/site-page";

export default async function Page({ params }: { params: Promise<{ siteId: string; pageId: string }> }) {
  const { siteId, pageId } = await params;
  const { site, canEdit } = await sitePage(siteId);
  const p = pageId === "new" ? null : await db.page.findFirst({ where: { id: pageId, siteId: site.id } });
  if (pageId !== "new" && !p) notFound();
  return <PageEditor key={p?.id ?? "new"} siteId={site.id} disabled={!canEdit} preview={previewBase(site.id)} initial={{ id: p?.id, type: p?.type ?? "CUSTOM", title: p?.title ?? "", slug: p?.slug ?? "", contentHtml: p?.contentHtml ?? "", metaTitle: p?.metaTitle ?? "", metaDescription: p?.metaDescription ?? "" }} />;
}
