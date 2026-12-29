import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import type { Role } from "@/generated/prisma/enums";
import { db } from "./db";
import { randomToken, sha256 } from "./crypto";
import { env } from "./env";
import { UserError } from "./errors";

const secure = () => env.appUrl.startsWith("https://");
/** El prefijo __Host- impide que las webs alojadas en subdominios toquen la sesión. */
const cookieName = () => (secure() ? "__Host-awf_session" : "awf_session");
const DAYS = 30;

const RANK: Record<Role, number> = { VIEWER: 0, EDITOR: 1, ADMIN: 2, OWNER: 3 };
export const hasRole = (role: Role, min: Role) => RANK[role] >= RANK[min];

export async function createSession(userId: string, workspaceId: string) {
  const token = randomToken();
  const expiresAt = new Date(Date.now() + DAYS * 864e5);
  await db.session.create({ data: { tokenHash: sha256(token), userId, workspaceId, expiresAt } });
  (await cookies()).set(cookieName(), token, { httpOnly: true, secure: secure(), sameSite: "lax", path: "/", expires: expiresAt });
}

export async function destroySession() {
  const jar = await cookies();
  const token = jar.get(cookieName())?.value;
  if (token) await db.session.deleteMany({ where: { tokenHash: sha256(token) } });
  jar.set(cookieName(), "", { httpOnly: true, secure: secure(), sameSite: "lax", path: "/", maxAge: 0 });
}

export const getSession = cache(async () => {
  const token = (await cookies()).get(cookieName())?.value;
  if (!token) return null;
  const s = await db.session.findUnique({ where: { tokenHash: sha256(token) }, include: { user: { select: { id: true, name: true, email: true } } } });
  if (!s || s.expiresAt < new Date()) return null;
  // El rol se lee en cada petición: retirarlo tiene efecto inmediato.
  const m = await db.membership.findUnique({
    where: { userId_workspaceId: { userId: s.userId, workspaceId: s.workspaceId } },
    include: { workspace: true },
  });
  if (!m) return null;
  return { user: s.user, workspace: m.workspace, role: m.role };
});
export type Ctx = NonNullable<Awaited<ReturnType<typeof getSession>>>;

export async function requireSession(): Promise<Ctx> {
  return (await getSession()) ?? redirect("/login");
}

/** Toda lectura de una web pasa por aquí: garantiza el aislamiento entre espacios. */
export async function getSiteFor(ctx: Ctx, siteId: string) {
  const site = await db.site.findFirst({ where: { id: siteId, workspaceId: ctx.workspace.id } });
  if (!site) throw new UserError("Web no encontrada.");
  return site;
}

export async function clientIp() {
  const h = await headers();
  return h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
}
