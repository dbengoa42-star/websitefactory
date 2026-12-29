import "server-only";
import { PermanentError, UserError } from "../errors";
import type { Photo } from "./photos";

const LOCALES: Record<string, string> = { es: "es-ES", en: "en-US", pt: "pt-PT", fr: "fr-FR", de: "de-DE", it: "it-IT" };
type Hit = { width: number; height: number; url: string; photographer: string; alt: string | null; src: { large: string; large2x: string } };

export async function searchPexels(apiKey: string, query: string, language: string, limit = 12): Promise<Photo[]> {
  const q = new URLSearchParams({ query, orientation: "landscape", locale: LOCALES[language] ?? "en-US", per_page: String(Math.min(80, limit)) });
  const r = await fetch(`https://api.pexels.com/v1/search?${q}`, { headers: { Authorization: apiKey }, signal: AbortSignal.timeout(15_000) }).catch(() => null);
  if (r?.status === 401 || r?.status === 403) throw new PermanentError("Pexels no acepta la clave.");
  if (r?.status === 429) throw new UserError("Se ha alcanzado el límite de peticiones de Pexels. Prueba dentro de una hora.");
  if (!r?.ok) throw new UserError("Pexels no responde ahora mismo.");
  const json = (await r.json().catch(() => null)) as { photos?: Hit[] } | null;
  return (json?.photos ?? []).map((p) => ({
    provider: "pexels", title: p.alt?.trim() || `Foto de ${p.photographer}`, thumb: p.src.large, url: p.src.large2x, pageUrl: p.url,
    license: "Pexels License", attribution: `${p.photographer}, Pexels`,
  }));
}
