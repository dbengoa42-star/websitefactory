import type { z } from "zod";

export type Source = { title: string; url: string };
export type CallMeta = { workspaceId: string; siteId?: string | null; task: string };

/**
 * Contrato que debe cumplir cualquier proveedor de IA. Para añadir otro modelo,
 * implementa esta interfaz y devuélvelo desde `getAI` en ./index.ts.
 */
export interface AIProvider {
  /** Devuelve un objeto que cumple `schema`. */
  object<S extends z.ZodType>(args: { system: string; prompt: string; schema: S; effort?: "low" | "medium" | "high"; meta: CallMeta }): Promise<z.output<S>>;
  /** Investiga en la web y devuelve notas junto con las fuentes consultadas. */
  research(args: { system: string; prompt: string; country: string; maxSearches: number; meta: CallMeta }): Promise<{ notes: string; sources: Source[] }>;
}
