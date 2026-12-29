"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { AI_MODELS } from "@/lib/options";
import { action } from "@/server/action";
import { verifyAnthropicKey } from "@/server/ai/anthropic";
import { hasRole } from "@/server/auth";
import { randomToken, sha256 } from "@/server/crypto";
import { db } from "@/server/db";
import { env } from "@/server/env";
import { UserError } from "@/server/errors";
import { credentialSchemas, saveCredentials } from "@/server/integrations/credentials";
import { verifyDataForSeo } from "@/server/integrations/dataforseo";
import { verifyGemini } from "@/server/integrations/gemini";
import { searchPexels } from "@/server/integrations/pexels";
import { Google } from "@/server/integrations/google";
import { Vercel } from "@/server/integrations/vercel";
import { log } from "@/server/log";

export const updateWorkspace = action(
  "ADMIN",
  z.object({ name: z.string().trim().min(1).max(80), monthlyAiBudgetUsd: z.coerce.number().min(0).max(100000), dailyArticleLimit: z.coerce.number().int().min(0).max(1000), aiModel: z.string().refine((m) => m in AI_MODELS, "Modelo no disponible") }),
  async (d, ctx) => {
    await db.workspace.update({ where: { id: ctx.workspace.id }, data: d });
    await log({ action: "workspace.updated", workspaceId: ctx.workspace.id, userId: ctx.user.id, detail: d });
    revalidatePath("/", "layout");
  },
);

const last4 = (s: string) => `…${s.slice(-4)}`;

export const connect = action(
  "ADMIN",
  z.discriminatedUnion("provider", [
    credentialSchemas.ANTHROPIC.extend({ provider: z.literal("ANTHROPIC") }),
    credentialSchemas.VERCEL.extend({ provider: z.literal("VERCEL") }),
    credentialSchemas.DATAFORSEO.extend({ provider: z.literal("DATAFORSEO") }),
    credentialSchemas.PEXELS.extend({ provider: z.literal("PEXELS") }),
    credentialSchemas.GEMINI.extend({ provider: z.literal("GEMINI") }),
  ]),
  async (d, ctx) => {
    const ws = ctx.workspace.id;
    // Se comprueba contra el servicio real antes de guardar.
    if (d.provider === "ANTHROPIC") {
      await verifyAnthropicKey(d.apiKey);
      await saveCredentials(ws, "ANTHROPIC", { apiKey: d.apiKey }, { hint: last4(d.apiKey) });
    } else if (d.provider === "VERCEL") {
      const user = await new Vercel(d.token, d.teamId).whoami();
      await saveCredentials(ws, "VERCEL", { token: d.token, teamId: d.teamId }, { hint: user, ...(d.teamId ? { team: d.teamId } : {}) });
    } else if (d.provider === "PEXELS") {
      await searchPexels(d.apiKey, "nature", "en", 1);
      await saveCredentials(ws, "PEXELS", { apiKey: d.apiKey }, { hint: last4(d.apiKey) });
    } else if (d.provider === "GEMINI") {
      await verifyGemini(d.apiKey);
      await saveCredentials(ws, "GEMINI", { apiKey: d.apiKey }, { hint: last4(d.apiKey) });
    } else {
      await verifyDataForSeo(d.login, d.password);
      await saveCredentials(ws, "DATAFORSEO", { login: d.login, password: d.password }, { hint: d.login });
    }
    await log({ action: "integration.connected", workspaceId: ws, userId: ctx.user.id, detail: { provider: d.provider } });
    revalidatePath("/", "layout");
  },
);

export const disconnect = action("ADMIN", z.object({ provider: z.enum(["ANTHROPIC", "GOOGLE", "VERCEL", "DATAFORSEO", "PEXELS", "GEMINI"]) }), async ({ provider }, ctx) => {
  await db.integration.deleteMany({ where: { workspaceId: ctx.workspace.id, provider } });
  if (provider === "GOOGLE") Google.forget(ctx.workspace.id);
  await log({ action: "integration.disconnected", workspaceId: ctx.workspace.id, userId: ctx.user.id, detail: { provider } });
  revalidatePath("/", "layout");
});

const role = z.enum(["ADMIN", "EDITOR", "VIEWER"]);

export const invite = action("ADMIN", z.object({ email: z.string().trim().toLowerCase().pipe(z.email("Email no válido")), role }), async (d, ctx) => {
  if (d.role === "ADMIN" && !hasRole(ctx.role, "OWNER")) throw new UserError("Solo el propietario puede nombrar administradores.");
  const token = randomToken();
  await db.invite.create({ data: { ...d, tokenHash: sha256(token), workspaceId: ctx.workspace.id, expiresAt: new Date(Date.now() + 7 * 864e5) } });
  await log({ action: "member.invited", workspaceId: ctx.workspace.id, userId: ctx.user.id, detail: { role: d.role } });
  revalidatePath("/settings");
  return { url: `${env.appUrl}/invite/${token}` };
});

export const setMember = action("OWNER", z.object({ membershipId: z.string(), role: role.nullable() }), async (d, ctx) => {
  const m = await db.membership.findFirst({ where: { id: d.membershipId, workspaceId: ctx.workspace.id } });
  if (!m || m.role === "OWNER") throw new UserError("No se puede cambiar este miembro.");
  if (d.role) await db.membership.update({ where: { id: m.id }, data: { role: d.role } });
  else await db.$transaction([db.membership.delete({ where: { id: m.id } }), db.session.deleteMany({ where: { userId: m.userId, workspaceId: ctx.workspace.id } })]);
  await log({ action: d.role ? "member.role" : "member.removed", workspaceId: ctx.workspace.id, userId: ctx.user.id, detail: { member: m.userId, role: d.role } });
  revalidatePath("/settings");
});
