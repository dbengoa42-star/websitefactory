import "server-only";
import { COUNTRIES } from "@/lib/options";
import type { SearchIntent } from "@/generated/prisma/enums";
import { PermanentError, UserError } from "../errors";
import { getCredentials } from "./credentials";

const API = "https://api.dataforseo.com/v3";
export type KeywordMetrics = { phrase: string; volume: number | null; cpc: number | null; competition: number | null; difficulty: number | null; intent: SearchIntent | null };

type Item = { keyword: string; keyword_info?: { search_volume?: number | null; cpc?: number | null; competition?: number | null }; keyword_properties?: { keyword_difficulty?: number | null }; search_intent_info?: { main_intent?: string | null } | null };
type Resp = { status_code: number; status_message: string; tasks?: { status_code: number; status_message: string; result?: { items?: Item[] | null }[] | null }[] };

async function call(login: string, password: string, path: string, body?: unknown): Promise<Resp> {
  const r = await fetch(API + path, {
    method: body ? "POST" : "GET", signal: AbortSignal.timeout(60_000), body: body ? JSON.stringify(body) : undefined,
    headers: { Authorization: "Basic " + Buffer.from(`${login}:${password}`).toString("base64"), "Content-Type": "application/json" },
  }).catch(() => null);
  if (!r) throw new UserError("No se pudo conectar con DataForSEO.");
  if (r.status === 401) throw new PermanentError("DataForSEO no acepta el usuario o la contraseña.");
  const j = (await r.json().catch(() => null)) as Resp | null;
  if (!j) throw new UserError(`DataForSEO respondió con un error ${r.status}.`);
  const task = j.tasks?.[0];
  if (j.status_code !== 20000) throw new UserError(`DataForSEO: ${j.status_message}`);
  if (task && task.status_code !== 20000) throw new PermanentError(`DataForSEO: ${task.status_message}`);
  return j;
}

export const verifyDataForSeo = (login: string, password: string) => call(login, password, "/appendix/user_data");

const INTENT: Record<string, SearchIntent> = { informational: "INFORMATIONAL", commercial: "COMMERCIAL", transactional: "TRANSACTIONAL", navigational: "NAVIGATIONAL" };
const parse = (r: Resp): KeywordMetrics[] =>
  (r.tasks?.[0]?.result?.[0]?.items ?? []).map((i) => ({
    phrase: i.keyword,
    volume: i.keyword_info?.search_volume ?? null, cpc: i.keyword_info?.cpc ?? null, competition: i.keyword_info?.competition ?? null,
    difficulty: i.keyword_properties?.keyword_difficulty ?? null, intent: INTENT[i.search_intent_info?.main_intent ?? ""] ?? null,
  }));

async function run(workspaceId: string, path: string, language: string, country: string, extra: object) {
  const c = await getCredentials(workspaceId, "DATAFORSEO");
  if (!c) throw new PermanentError("Conecta DataForSEO en Integraciones para obtener métricas reales.");
  const location = COUNTRIES[country]?.dfs;
  if (!location) throw new PermanentError("País no disponible en DataForSEO.");
  return parse(await call(c.login, c.password, path, [{ location_name: location, language_code: language, ...extra }]));
}

export const keywordMetrics = (ws: string, language: string, country: string, keywords: string[]) =>
  run(ws, "/dataforseo_labs/google/keyword_overview/live", language, country, { keywords: keywords.slice(0, 700).map((k) => k.toLowerCase()) });
export const keywordIdeas = (ws: string, language: string, country: string, seeds: string[]) =>
  run(ws, "/dataforseo_labs/google/keyword_ideas/live", language, country, { keywords: seeds.slice(0, 200), limit: 100 });
