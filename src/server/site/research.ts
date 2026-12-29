import "server-only";
import { Prisma } from "@/generated/prisma/client";
import { db } from "../db";
import { getAI } from "../ai";
import { nicheReportPrompt, nicheResearchPrompt, RESEARCH_SYSTEM } from "../ai/prompts";
import { nicheReportSchema, type NicheReport } from "../ai/schemas";
import { getCredentials } from "../integrations/credentials";
import { keywordMetrics, type KeywordMetrics } from "../integrations/dataforseo";

export async function runResearch(researchId: string) {
  const r = await db.research.update({ where: { id: researchId }, data: { status: "RUNNING", error: null } });
  const ai = await getAI(r.workspaceId);
  const meta = { workspaceId: r.workspaceId, siteId: r.siteId, task: "research" };
  const { notes, sources } = await ai.research({ system: RESEARCH_SYSTEM, prompt: nicheResearchPrompt(r), country: r.country, maxSearches: 8, meta });
  const report = await ai.object({ system: RESEARCH_SYSTEM, prompt: nicheReportPrompt(r, notes, sources), schema: nicheReportSchema, meta });
  const urls = new Set(sources.map((s) => s.url));
  report.competitors = report.competitors.filter((c) => urls.has(c.url));
  await db.research.update({ where: { id: researchId }, data: { status: "COMPLETED", report, sources } });
  if (r.siteId) await importKeywords(r.siteId, report);
  return report;
}

const clean = (p: string) => p.trim().replace(/\s+/g, " ").toLowerCase().slice(0, 120);

/** Guarda clusters y palabras clave. Las métricas quedan vacías hasta tener una fuente real. */
export async function importKeywords(siteId: string, report: NicheReport) {
  for (const c of report.clusters) {
    const cluster = await db.cluster.upsert({ where: { siteId_name: { siteId, name: c.name.slice(0, 100) } }, create: { siteId, name: c.name.slice(0, 100) }, update: {} });
    await db.keyword.createMany({
      skipDuplicates: true,
      data: c.keywords.map((k) => ({ siteId, clusterId: cluster.id, phrase: clean(k.phrase), intent: k.intent, source: "AI_IDEA" as const, aiPotential: Math.min(5, Math.max(1, k.potential)) })),
    });
  }
  const site = await db.site.findUniqueOrThrow({ where: { id: siteId } });
  if (await getCredentials(site.workspaceId, "DATAFORSEO")) await refreshMetrics(siteId).catch((e) => console.error("metrics", e));
}

export async function saveMetrics(siteId: string, rows: KeywordMetrics[], source: "DATAFORSEO" | "CSV", create: boolean) {
  let n = 0;
  for (const r of rows) {
    const phrase = clean(r.phrase);
    if (!phrase) continue;
    const m = { volume: r.volume, cpc: r.cpc === null ? null : new Prisma.Decimal(r.cpc.toFixed(2)), competition: r.competition, difficulty: r.difficulty, metricsSource: source, metricsAt: new Date(), ...(r.intent ? { intent: r.intent } : {}) };
    const key = { siteId_phrase: { siteId, phrase } };
    if (create) { await db.keyword.upsert({ where: key, create: { siteId, phrase, source, ...m }, update: m }); n++; }
    else n += (await db.keyword.updateMany({ where: { siteId, phrase }, data: m })).count;
  }
  return n;
}

export async function refreshMetrics(siteId: string) {
  const site = await db.site.findUniqueOrThrow({ where: { id: siteId }, include: { keywords: { select: { phrase: true }, take: 700 } } });
  if (!site.keywords.length) return 0;
  return saveMetrics(siteId, await keywordMetrics(site.workspaceId, site.language, site.country, site.keywords.map((k) => k.phrase)), "DATAFORSEO", false);
}

export type Priority = { value: number; basis: "datos" | "estimación" };
/** Prioridad 0–100. Con métricas reales combina demanda, dificultad y CPC; sin ellas, solo la valoración de la IA. */
export function keywordPriority(k: { volume: number | null; difficulty: number | null; cpc: number | null; aiPotential: number | null; intent: string }): Priority | null {
  if (k.volume !== null) {
    const demand = Math.min(1, Math.log10(k.volume + 1) / 4.5);
    const ease = k.difficulty === null ? 0.5 : 1 - k.difficulty / 100;
    const value = k.cpc === null ? 0.3 : Math.min(1, k.cpc / 2);
    return { value: Math.round((demand * 0.45 + ease * 0.35 + value * 0.2) * 100), basis: "datos" };
  }
  return k.aiPotential === null ? null : { value: k.aiPotential * 20, basis: "estimación" };
}

/** Lee CSV de Google Keyword Planner, Ahrefs, Semrush o propio (separado por comas, punto y coma o tabulador). */
export function parseKeywordCsv(text: string): KeywordMetrics[] {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim());
  const H = {
    phrase: /^(keyword|palabra clave|keywords|query|consulta|top queries)$/i,
    volume: /^(volume|volumen|search volume|avg\.? monthly searches|promedio de b[uú]squedas mensuales|search volume \(avg\))$/i,
    cpc: /^(cpc|cpc \(\w+\)|top of page bid \(high range\)|puja por la parte superior de la p[aá]gina \(intervalo alto\))$/i,
    difficulty: /^(kd|difficulty|dificultad|keyword difficulty|kd %)$/i,
    competition: /^(competition \(indexed value\)|competencia \(valor indexado\)|com\.?)$/i,
  };
  for (let i = 0; i < Math.min(lines.length, 5); i++) {
    const sep = ["\t", ";", ","].sort((a, b) => lines[i]!.split(b).length - lines[i]!.split(a).length)[0]!;
    const head = split(lines[i]!, sep).map((h) => h.trim());
    const at = Object.fromEntries(Object.entries(H).map(([k, re]) => [k, head.findIndex((h) => re.test(h))])) as Record<keyof typeof H, number>;
    if (at.phrase < 0) continue;
    return lines.slice(i + 1, 5001).flatMap((l) => {
      const c = split(l, sep);
      const phrase = c[at.phrase]?.trim();
      if (!phrase) return [];
      const n = (k: keyof typeof H) => (at[k] < 0 ? null : parseNumber(c[at[k]] ?? ""));
      const volume = n("volume"), difficulty = n("difficulty"), comp = n("competition");
      return [{ phrase, volume: volume === null ? null : Math.round(volume), cpc: n("cpc"), difficulty: difficulty === null ? null : Math.min(100, Math.max(0, Math.round(difficulty))), competition: comp === null ? null : comp > 1 ? comp / 100 : comp, intent: null }];
    });
  }
  return [];
}
function split(line: string, sep: string) {
  const out: string[] = [];
  let cur = "", q = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (ch === '"') { if (q && line[i + 1] === '"') { cur += '"'; i++; } else q = !q; }
    else if (ch === sep && !q) { out.push(cur); cur = ""; }
    else cur += ch;
  }
  return [...out, cur];
}
export function parseNumber(s: string): number | null {
  let t = s.replace(/[^\d.,-]/g, "");
  if (!/\d/.test(t)) return null;
  if (/^0[.,]\d+$/.test(t)) return Number(t.replace(",", "."));
  // El último separador seguido de 1-2 cifras es decimal; el resto son miles.
  const m = /[.,](\d{1,2})$/.exec(t);
  t = m ? t.slice(0, m.index).replace(/[.,]/g, "") + "." + m[1] : t.replace(/[.,]/g, "");
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}
