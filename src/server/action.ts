import "server-only";
import { unstable_rethrow } from "next/navigation";
import { z } from "zod";
import type { Role } from "@/generated/prisma/enums";
import { getSession, hasRole, type Ctx } from "./auth";
import { UserError } from "./errors";
import { log } from "./log";
import { enforceRateLimit } from "./ratelimit";

export type ActionResult<T> = { ok: true; data: T } | { ok: false; error: string };

export function toFailure(e: unknown): { ok: false; error: string } | null {
  if (e instanceof UserError) return { ok: false, error: e.message };
  if (e instanceof z.ZodError) {
    const i = e.issues[0];
    return { ok: false, error: i ? `${i.path.length ? i.path.join(".") + ": " : ""}${i.message}` : "Datos no válidos." };
  }
  return null;
}

/** Envoltorio de toda acción: sesión, rol, límite de peticiones, validación y registro de errores. */
export function action<S extends z.ZodType, R>(role: Role, schema: S, fn: (input: z.output<S>, ctx: Ctx) => Promise<R>) {
  return async (raw: z.input<S>): Promise<ActionResult<R>> => {
    let ctx: Ctx | null = null;
    try {
      ctx = await getSession();
      if (!ctx) return { ok: false, error: "Tu sesión ha caducado. Vuelve a entrar." };
      if (!hasRole(ctx.role, role)) return { ok: false, error: "Tu rol no permite esta acción." };
      await enforceRateLimit(`action:${ctx.user.id}`, 120, 60);
      return { ok: true, data: await fn(schema.parse(raw), ctx) };
    } catch (e) {
      unstable_rethrow(e);
      const f = toFailure(e);
      if (f) return f;
      await log({ action: "action.error", level: "error", workspaceId: ctx?.workspace.id, userId: ctx?.user.id, detail: { message: String(e), stack: e instanceof Error ? e.stack : undefined } });
      return { ok: false, error: "Error interno. Se ha guardado en el registro." };
    }
  };
}
