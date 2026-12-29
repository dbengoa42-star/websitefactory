import "server-only";
import { db } from "./db";
import { UserError } from "./errors";

/** Ventana fija en PostgreSQL: funciona igual con varias instancias. */
export async function rateLimit(key: string, max: number, windowSec: number): Promise<boolean> {
  const rows = await db.$queryRaw<{ count: number }[]>`
    INSERT INTO "RateLimit" ("key", "count", "resetAt")
    VALUES (${key}, 1, now() + make_interval(secs => ${windowSec}))
    ON CONFLICT ("key") DO UPDATE SET
      "count" = CASE WHEN "RateLimit"."resetAt" < now() THEN 1 ELSE "RateLimit"."count" + 1 END,
      "resetAt" = CASE WHEN "RateLimit"."resetAt" < now() THEN now() + make_interval(secs => ${windowSec}) ELSE "RateLimit"."resetAt" END
    RETURNING "count"`;
  return (rows[0]?.count ?? 1) <= max;
}
export async function enforceRateLimit(key: string, max: number, windowSec: number) {
  if (!(await rateLimit(key, max, windowSec))) throw new UserError("Demasiadas peticiones. Espera un momento y vuelve a intentarlo.");
}
