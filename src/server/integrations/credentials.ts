import "server-only";
import { z } from "zod";
import type { Prisma } from "@/generated/prisma/client";
import type { IntegrationProvider } from "@/generated/prisma/enums";
import { decrypt, encrypt } from "../crypto";
import { db } from "../db";
import { env } from "../env";

export const credentialSchemas = {
  ANTHROPIC: z.object({ apiKey: z.string().trim().min(20, "La clave parece incompleta") }),
  VERCEL: z.object({ token: z.string().trim().min(20, "El token parece incompleto"), teamId: z.string().trim().default("") }),
  DATAFORSEO: z.object({ login: z.string().trim().min(3), password: z.string().trim().min(3) }),
  PEXELS: z.object({ apiKey: z.string().trim().min(20, "La clave parece incompleta") }),
  GEMINI: z.object({ apiKey: z.string().trim().min(20, "La clave parece incompleta") }),
  GOOGLE: z.object({ refreshToken: z.string().min(1) }),
};
export type Credentials = { [K in keyof typeof credentialSchemas]: z.output<(typeof credentialSchemas)[K]> };

const aad = (workspaceId: string, provider: string) => `${workspaceId}:${provider}`;

export async function saveCredentials<P extends IntegrationProvider>(workspaceId: string, provider: P, value: Credentials[P], meta: Prisma.InputJsonObject) {
  const secret = encrypt(JSON.stringify(value), aad(workspaceId, provider));
  const data = { secret, meta, status: "CONNECTED" as const, lastError: null };
  await db.integration.upsert({ where: { workspaceId_provider: { workspaceId, provider } }, create: { workspaceId, provider, ...data }, update: data });
}

export async function getCredentials<P extends IntegrationProvider>(workspaceId: string, provider: P): Promise<Credentials[P] | null> {
  const row = await db.integration.findUnique({ where: { workspaceId_provider: { workspaceId, provider } } });
  if (!row) return provider === "ANTHROPIC" && env.anthropicKey ? ({ apiKey: env.anthropicKey } as Credentials[P]) : null;
  return credentialSchemas[provider].parse(JSON.parse(decrypt(row.secret, aad(workspaceId, provider)))) as Credentials[P];
}

export async function markIntegrationError(workspaceId: string, provider: IntegrationProvider, error: string | null) {
  await db.integration.updateMany({ where: { workspaceId, provider }, data: { status: error ? "ERROR" : "CONNECTED", lastError: error } });
}

/** Qué está conectado, sin exponer secretos. */
export async function connections(workspaceId: string) {
  const rows = await db.integration.findMany({ where: { workspaceId }, select: { provider: true, meta: true, status: true, lastError: true, updatedAt: true } });
  const by = Object.fromEntries(rows.map((r) => [r.provider, r])) as Partial<Record<IntegrationProvider, (typeof rows)[number]>>;
  return { by, ai: !!by.ANTHROPIC || !!env.anthropicKey, aiFromEnv: !by.ANTHROPIC && !!env.anthropicKey, google: !!by.GOOGLE, vercel: !!by.VERCEL, keywords: !!by.DATAFORSEO, pexels: !!by.PEXELS, imageAi: !!by.GEMINI };
}
