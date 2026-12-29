import "server-only";
import { db } from "../db";
import { getAI } from "../ai";
import { nicheStudyReportPrompt, nicheStudyResearchPrompt, RESEARCH_SYSTEM } from "../ai/prompts";
import { nicheStudySchema } from "../ai/schemas";
import { UserError } from "../errors";
import { getCredentials } from "../integrations/credentials";
import { keywordMetrics, type KeywordMetrics } from "../integrations/dataforseo";
import { log } from "../log";

const bound = (n: number) => Math.min(5, Math.max(1, Math.round(n)));

export async function runNicheStudy(studyId: string) {
  const s = await db.nicheStudy.findUnique({ where: { id: studyId } });
  if (!s) return; // se borró antes de empezar
  await db.nicheStudy.updateMany({ where: { id: studyId }, data: { status: "RUNNING", error: null } });
  const ai = await getAI(s.workspaceId);
  const meta = { workspaceId: s.workspaceId, task: "niches" };
  const { notes, sources } = await ai.research({ system: RESEARCH_SYSTEM, prompt: nicheStudyResearchPrompt(s), country: s.country, maxSearches: 14, meta });
  const report = await ai.object({ system: RESEARCH_SYSTEM, prompt: nicheStudyReportPrompt(s, notes, sources), schema: nicheStudySchema, meta });
  const urls = new Set(sources.map((x) => x.url));
  const seen = new Set<string>();
  report.niches = report.niches.filter((n) => { const k = n.name.trim().toLowerCase(); return !!k && !seen.has(k) && !!seen.add(k); }).slice(0, 10).map((n) => ({
    ...n, name: n.name.trim().slice(0, 200), demand: bound(n.demand), ease: bound(n.ease), ads: bound(n.ads), breadth: bound(n.breadth), safety: bound(n.safety),
    keywords: n.keywords.slice(0, 8), firstArticles: n.firstArticles.slice(0, 5), competitors: n.competitors.filter((c) => urls.has(c.url)),
  }));
  if (!report.niches.length) throw new UserError("El estudio no ha devuelto ningún nicho.");
  let metrics: KeywordMetrics[] = [];
  if (await getCredentials(s.workspaceId, "DATAFORSEO")) {
    // Si el servicio de datos falla, el estudio sigue siendo útil como estimación.
    metrics = await keywordMetrics(s.workspaceId, s.language, s.country, [...new Set(report.niches.flatMap((n) => n.keywords))]).catch(async (e) => {
      await log({ action: "niches.metrics", level: "warn", workspaceId: s.workspaceId, detail: { message: e instanceof UserError ? e.message : String(e) } });
      return [];
    });
  }
  await db.nicheStudy.updateMany({ where: { id: studyId }, data: { status: "COMPLETED", report, metrics, sources } });
}
