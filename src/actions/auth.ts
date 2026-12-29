"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { toFailure } from "@/server/action";
import { clientIp, createSession, destroySession } from "@/server/auth";
import { hashPassword, sha256, verifyPassword } from "@/server/crypto";
import { db } from "@/server/db";
import { env } from "@/server/env";
import { UserError } from "@/server/errors";
import { log } from "@/server/log";
import { enforceRateLimit } from "@/server/ratelimit";

type State = { error?: string } | null;
const email = z.string().trim().toLowerCase().pipe(z.email("Email no válido"));
const password = z.string().min(10, "La contraseña debe tener al menos 10 caracteres").max(200);
const registerSchema = z.object({ name: z.string().trim().min(2, "Escribe tu nombre").max(80), email, password });

async function guard(fn: () => Promise<string>): Promise<State> {
  let to: string;
  try {
    to = await fn();
  } catch (e) {
    const f = toFailure(e);
    if (f) return { error: f.error };
    await log({ action: "auth.error", level: "error", detail: { message: String(e) } });
    return { error: "Error interno. Inténtalo de nuevo." };
  }
  redirect(to);
}

export async function signupOpen() {
  return env.allowSignup || (await db.user.count()) === 0;
}

export async function register(_s: State, form: FormData): Promise<State> {
  return guard(async () => {
    await enforceRateLimit(`register:${await clientIp()}`, 10, 3600);
    if (!(await signupOpen())) throw new UserError("El registro está cerrado. Pide una invitación.");
    const d = registerSchema.parse(Object.fromEntries(form));
    if (await db.user.findUnique({ where: { email: d.email } })) throw new UserError("Ya existe una cuenta con ese email.");
    const passwordHash = await hashPassword(d.password);
    const ws = await db.workspace.create({ data: { name: `Espacio de ${d.name}`, memberships: { create: { role: "OWNER", user: { create: { email: d.email, name: d.name, passwordHash } } } } }, include: { memberships: true } });
    await createSession(ws.memberships[0]!.userId, ws.id);
    await log({ action: "auth.register", workspaceId: ws.id, userId: ws.memberships[0]!.userId });
    return "/";
  });
}

// Se compara siempre contra un hash para que el tiempo de respuesta no revele si el email existe.
let dummy: Promise<string> | undefined;

export async function login(_s: State, form: FormData): Promise<State> {
  return guard(async () => {
    const d = z.object({ email, password: z.string().max(200) }).parse(Object.fromEntries(form));
    const ip = await clientIp();
    await enforceRateLimit(`login:${ip}`, 30, 900);
    await enforceRateLimit(`login:${sha256(d.email)}`, 10, 900);
    const user = await db.user.findUnique({ where: { email: d.email }, include: { memberships: true } });
    const ok = await verifyPassword(d.password, user?.passwordHash ?? (await (dummy ??= hashPassword("x"))));
    if (!user || !ok) {
      await log({ action: "auth.failed", level: "warn", detail: { ip } });
      throw new UserError("Email o contraseña incorrectos.");
    }
    const m = user.memberships[0];
    if (!m) throw new UserError("Tu cuenta no pertenece a ningún espacio de trabajo.");
    await createSession(user.id, m.workspaceId);
    await log({ action: "auth.login", workspaceId: m.workspaceId, userId: user.id });
    return "/";
  });
}

export async function logout() {
  await destroySession();
  redirect("/login");
}

export async function acceptInvite(token: string, _s: State, form: FormData): Promise<State> {
  return guard(async () => {
    await enforceRateLimit(`invite:${await clientIp()}`, 20, 3600);
    const invite = await db.invite.findUnique({ where: { tokenHash: sha256(token) } });
    if (!invite || invite.acceptedAt || invite.expiresAt < new Date()) throw new UserError("La invitación no es válida o ha caducado.");
    const existing = await db.user.findUnique({ where: { email: invite.email } });
    let userId: string;
    if (existing) {
      if (!(await verifyPassword(String(form.get("password") ?? ""), existing.passwordHash))) throw new UserError("Ya tienes cuenta: escribe tu contraseña actual.");
      userId = existing.id;
    } else {
      const d = registerSchema.omit({ email: true }).parse(Object.fromEntries(form));
      userId = (await db.user.create({ data: { email: invite.email, name: d.name, passwordHash: await hashPassword(d.password) } })).id;
    }
    const claimed = await db.invite.updateMany({ where: { id: invite.id, acceptedAt: null }, data: { acceptedAt: new Date() } });
    if (!claimed.count) throw new UserError("La invitación ya se ha usado.");
    await db.membership.upsert({ where: { userId_workspaceId: { userId, workspaceId: invite.workspaceId } }, create: { userId, workspaceId: invite.workspaceId, role: invite.role }, update: {} });
    await createSession(userId, invite.workspaceId);
    await log({ action: "auth.invite.accepted", workspaceId: invite.workspaceId, userId });
    return "/";
  });
}
