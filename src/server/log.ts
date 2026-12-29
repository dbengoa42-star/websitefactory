import "server-only";
import { db } from "./db";

type Entry = { action: string; workspaceId?: string | null; userId?: string | null; siteId?: string | null; level?: "info" | "warn" | "error"; detail?: Record<string, unknown> };

/** Registro estructurado en stdout y en la tabla de auditoría. Nunca lanza. */
export async function log(e: Entry) {
  const level = e.level ?? "info";
  console[level === "error" ? "error" : level === "warn" ? "warn" : "log"](JSON.stringify({ t: new Date().toISOString(), ...e, level }));
  try {
    await db.auditLog.create({
      data: { action: e.action, level, workspaceId: e.workspaceId, userId: e.userId, siteId: e.siteId, detail: JSON.parse(JSON.stringify(e.detail ?? {})) },
    });
  } catch (err) {
    console.error("audit log failed", err);
  }
}
