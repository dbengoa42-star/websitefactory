import "server-only";
import { after } from "next/server";
import type { Job } from "@/generated/prisma/client";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "../db";
import { env } from "../env";
import { PermanentError, publicMessage as publicMessageOf } from "../errors";
import { log } from "../log";

export type JobContext = { job: Job; lastAttempt: boolean };
export type Handler = {
  run: (payload: Record<string, unknown>, ctx: JobContext) => Promise<void>;
  /** Se llama una vez cuando la tarea falla definitivamente, para no dejar nada a medias. */
  onFailed?: (payload: Record<string, unknown>, message: string) => Promise<void>;
};

/** Trabajos que no pueden solaparse para una misma web. */
const EXCLUSIVE = ["workflow.advance", "site.publish"];
const STALE_MS = 3 * 60_000;

export async function enqueue(type: string, opts: { payload?: Prisma.InputJsonObject; siteId?: string; workspaceId?: string; dedupeKey?: string; runAt?: Date; maxAttempts?: number } = {}) {
  // ON CONFLICT DO NOTHING: si ya hay uno igual en cola, no se crea otro.
  const r = await db.job.createMany({ data: [{ type, payload: opts.payload ?? {}, siteId: opts.siteId, workspaceId: opts.workspaceId, dedupeKey: opts.dedupeKey, runAt: opts.runAt, maxAttempts: opts.maxAttempts }], skipDuplicates: true });
  kick();
  return r.count === 1;
}

/** Procesa la cola al terminar la petición actual, si estamos dentro de una. */
export function kick() {
  if (!env.jobsInline || process.env.AWF_WORKER) return;
  try {
    after(async () => {
      const { handlers } = await import("./handlers");
      await runDue(handlers, { budgetMs: 240_000 });
    });
  } catch {
    // Fuera de una petición (worker, pruebas): lo recogerá el siguiente ciclo.
  }
}

async function claim(): Promise<Job | null> {
  const stale = new Date(Date.now() - STALE_MS);
  const rows = await db.$queryRaw<{ id: string }[]>`
    UPDATE "Job" SET "status" = 'RUNNING', "lockedAt" = now(), "attempts" = "attempts" + 1, "dedupeKey" = NULL
    WHERE "id" = (
      SELECT j."id" FROM "Job" j
      WHERE ((j."status" = 'QUEUED' AND j."runAt" <= now()) OR (j."status" = 'RUNNING' AND j."lockedAt" < ${stale}))
        AND NOT (j."type" = ANY(${EXCLUSIVE}) AND EXISTS (
          SELECT 1 FROM "Job" r WHERE r."id" <> j."id" AND r."type" = j."type" AND r."siteId" = j."siteId"
            AND r."status" = 'RUNNING' AND r."lockedAt" >= ${stale}))
      ORDER BY j."runAt" LIMIT 1 FOR UPDATE SKIP LOCKED)
    RETURNING "id"`;
  return rows[0] ? db.job.findUnique({ where: { id: rows[0].id } }) : null;
}

let active = 0;
const MAX_PARALLEL = 3;

export async function runDue(handlers: Record<string, Handler>, { budgetMs = 60_000, maxJobs = Infinity } = {}) {
  if (active >= MAX_PARALLEL) return 0;
  active++;
  const end = Date.now() + budgetMs;
  let n = 0;
  try {
    while (Date.now() < end && n < maxJobs) {
      const job = await claim();
      if (!job) break;
      n++;
      await execute(job, handlers);
    }
  } finally {
    active--;
  }
  return n;
}

async function execute(job: Job, handlers: Record<string, Handler>) {
  const beat = setInterval(() => {
    db.job.updateMany({ where: { id: job.id, status: "RUNNING" }, data: { lockedAt: new Date() } }).catch(() => {});
  }, 45_000);
  const lastAttempt = job.attempts >= job.maxAttempts;
  const h = handlers[job.type];
  try {
    if (!h) throw new PermanentError(`Tipo de tarea desconocido: ${job.type}`);
    if (job.attempts > job.maxAttempts) throw new PermanentError("La tarea se interrumpió demasiadas veces.");
    await h.run(job.payload as Record<string, unknown>, { job, lastAttempt });
    await db.job.updateMany({ where: { id: job.id, status: "RUNNING" }, data: { status: "DONE", finishedAt: new Date(), lastError: null } });
  } catch (e) {
    const failed = lastAttempt || e instanceof PermanentError;
    const message = e instanceof Error ? e.message : String(e);
    await db.job.updateMany({
      where: { id: job.id, status: "RUNNING" },
      data: failed
        ? { status: "FAILED", finishedAt: new Date(), lastError: message }
        : { status: "QUEUED", runAt: new Date(Date.now() + 15_000 * 2 ** job.attempts), lastError: message },
    });
    await log({ action: `job.${job.type}.${failed ? "failed" : "retry"}`, level: failed ? "error" : "warn", workspaceId: job.workspaceId, siteId: job.siteId, detail: { jobId: job.id, attempt: job.attempts, message } });
    if (failed) await h?.onFailed?.(job.payload as Record<string, unknown>, publicMessageOf(e)).catch((err) => console.error("onFailed", err));
  } finally {
    clearInterval(beat);
  }
}
