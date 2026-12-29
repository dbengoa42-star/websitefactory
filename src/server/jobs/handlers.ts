import "server-only";
import { db } from "../db";
import { UserError } from "../errors";
import { syncSiteMetrics } from "../integrations/google";
import { log } from "../log";
import { addArticleImages, generationFailed, researchArticle, reviewArticle, writeArticle } from "../site/articles";
import { createBackup } from "../site/backup";
import { publishSite, submitSitemap } from "../site/publish";
import { runNicheStudy } from "../site/niches";
import { runResearch } from "../site/research";
import { advance } from "../site/workflow";
import type { Handler } from "./queue";

type P<F extends (p: never, ...r: never[]) => unknown> = Parameters<F>[0];
const failArticle: Handler["onFailed"] = (p, m) => generationFailed(p as { articleId: string }, m);

export const handlers: Record<string, Handler> = {
  "workflow.advance": { run: (p, c) => advance(p.runId as string, c.lastAttempt) },
  "research.run": {
    run: async (p) => void (await runResearch(p.researchId as string)),
    onFailed: async (p, error) => void (await db.research.update({ where: { id: p.researchId as string }, data: { status: "ERROR", error } })),
  },
  "niches.run": {
    run: async (p) => void (await runNicheStudy(p.studyId as string)),
    onFailed: async (p, error) => void (await db.nicheStudy.updateMany({ where: { id: p.studyId as string }, data: { status: "ERROR", error } })),
  },
  "article.research": { run: (p) => researchArticle(p as P<typeof researchArticle>), onFailed: failArticle },
  "article.write": { run: (p) => writeArticle(p as P<typeof writeArticle>), onFailed: failArticle },
  "article.images": { run: (p) => addArticleImages(p as P<typeof addArticleImages>), onFailed: (p, m) => generationFailed(p.review as { articleId: string }, m) },
  "article.review": { run: (p) => reviewArticle(p as P<typeof reviewArticle>), onFailed: failArticle },
  "site.publish": { run: async (p, c) => void (await publishSite(c.job.siteId!, String(p.reason ?? ""))) },
  "site.backup": { run: async (p, c) => void (await createBackup(c.job.siteId!, String(p.kind ?? "manual"))) },
  "google.sitemap": { run: (_p, c) => submitSitemap(c.job.siteId!) },
  "google.sync": {
    run: async (_p, c) => {
      const site = await db.site.findUniqueOrThrow({ where: { id: c.job.siteId! }, include: { domains: { where: { isPrimary: true, status: "VERIFIED" } } } });
      const r = await syncSiteMetrics(site, site.domains[0]?.host ?? null);
      if (r.errors.length) await log({ action: "google.sync.partial", level: "warn", workspaceId: site.workspaceId, siteId: site.id, detail: r });
      if (r.errors.length && !r.done.length) throw new UserError(r.errors.join(" · "));
    },
  },
};
