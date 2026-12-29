import "server-only";
import { notFound } from "next/navigation";
import { cache } from "react";
import { hasRole, requireSession } from "./auth";
import { db } from "./db";

/** Sesión y web de la pantalla actual, comprobando que pertenece al espacio de trabajo. */
export const sitePage = cache(async (siteId: string) => {
  const s = await requireSession();
  const site = await db.site.findFirst({ where: { id: siteId, workspaceId: s.workspace.id } });
  if (!site) notFound();
  return { s, site, canEdit: hasRole(s.role, "EDITOR"), canAdmin: hasRole(s.role, "ADMIN"), isOwner: hasRole(s.role, "OWNER") };
});
export type SiteParams = { params: Promise<{ siteId: string }> };
