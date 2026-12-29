import { notFound } from "next/navigation";
import { PageEditor } from "@/components/page-editor";
import { db } from "@/server/db";
import { connections } from "@/server/integrations/credentials";
import { previewBase } from "@/server/preview";
import { sitePage } from "@/server/site-page";

export default async function Page({ params }: { params: Promise<{ siteId: string; pageId: string }> }) {
  const { siteId, pageId } = await params;
  const { s, site, canEdit } = await sitePage(siteId);
  const p = pageId === "new" ? null : await db.page.findFirst({ where: { id: pageId, siteId: site.id } });
  if (pageId !== "new" && !p) notFound();
  const conn = await connections(s.workspace.id);
  return <PageEditor key={p?.id ?? "new"} siteId={site.id} photos={{ pexels: conn.pexels, ai: conn.imageAi }} disabled={!canEdit} preview={previewBase(site.id)} initial={{ id: p?.id, type: p?.type ?? "CUSTOM", title: p?.title ?? "", slug: p?.slug ?? "", contentHtml: p?.contentHtml ?? "", metaTitle: p?.metaTitle ?? "", metaDescription: p?.metaDescription ?? "" }} />;
}
