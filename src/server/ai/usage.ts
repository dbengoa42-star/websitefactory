import "server-only";
import { AI_MODELS, formatMoneyUsd, IMAGE_MODEL, IMAGE_PRICE } from "./pricing";
import { db } from "../db";
import { PermanentError } from "../errors";
import type { CallMeta } from "./provider";

export type Tokens = { input: number; output: number; cacheRead: number; cacheWrite: number; webSearches: number };

export function costUsd(model: string, t: Tokens) {
  // Un modelo desconocido se cobra al precio más alto conocido: mejor pasarse que quedarse corto.
  const p = model === IMAGE_MODEL ? IMAGE_PRICE : AI_MODELS[model] ?? AI_MODELS["claude-opus-5-6"]!;
  return (t.input * p.input + t.output * p.output + t.cacheRead * p.cacheRead + t.cacheWrite * p.input * 1.25) / 1e6 + t.webSearches * 0.01;
}

export async function monthSpend(workspaceId: string) {
  const now = new Date();
  const from = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
  const r = await db.aiUsage.aggregate({ where: { workspaceId, createdAt: { gte: from } }, _sum: { costUsd: true } });
  return Number(r._sum.costUsd ?? 0);
}

export async function assertBudget(workspaceId: string) {
  const ws = await db.workspace.findUniqueOrThrow({ where: { id: workspaceId } });
  const limit = Number(ws.monthlyAiBudgetUsd);
  const spent = await monthSpend(workspaceId);
  if (spent >= limit) throw new PermanentError(`Presupuesto mensual de IA agotado (${formatMoneyUsd(spent)} de ${formatMoneyUsd(limit)}). Amplíalo en Ajustes.`);
  return ws;
}

export async function recordUsage(meta: CallMeta, model: string, t: Tokens) {
  await db.aiUsage.create({
    data: { workspaceId: meta.workspaceId, siteId: meta.siteId, task: meta.task, model, inputTokens: t.input, outputTokens: t.output, cacheReadTokens: t.cacheRead, cacheWriteTokens: t.cacheWrite, webSearches: t.webSearches, costUsd: costUsd(model, t).toFixed(6) },
  });
}
