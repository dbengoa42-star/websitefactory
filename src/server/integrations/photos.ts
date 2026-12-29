import "server-only";
import { UserError } from "../errors";
import { searchCommons, WIKIMEDIA_HEADERS } from "./commons";
import { getCredentials } from "./credentials";
import { searchPexels } from "./pexels";

export type PhotoProvider = "commons" | "pexels";
/** Foto de uso libre, con lo necesario para acreditarla. */
export type Photo = { provider: PhotoProvider; title: string; thumb: string; url: string; pageUrl: string; license: string; attribution: string };

export async function searchPhotos(workspaceId: string, provider: PhotoProvider, query: string, language: string): Promise<Photo[]> {
  if (provider === "commons") return searchCommons(query);
  const c = await getCredentials(workspaceId, "PEXELS");
  if (!c) throw new UserError("Conecta Pexels en Integraciones para buscar en su catálogo.");
  return searchPexels(c.apiKey, query, language);
}

const HOSTS: Record<PhotoProvider, { file: string; page: RegExp }> = {
  commons: { file: "upload.wikimedia.org", page: /^https:\/\/commons\.wikimedia\.org\// },
  pexels: { file: "images.pexels.com", page: /^https:\/\/www\.pexels\.com\// },
};

/** Solo descarga de los servidores conocidos: evita que se use como proxy hacia la red interna. */
export async function downloadPhoto(p: Pick<Photo, "provider" | "url" | "pageUrl">): Promise<Buffer> {
  const h = HOSTS[p.provider], u = new URL(p.url);
  if (u.protocol !== "https:" || u.hostname !== h.file || u.port || !h.page.test(p.pageUrl)) throw new UserError("Origen de imagen no permitido.");
  const r = await fetch(u, { headers: p.provider === "commons" ? WIKIMEDIA_HEADERS : {}, redirect: "error", signal: AbortSignal.timeout(30_000) }).catch(() => null);
  if (!r?.ok) throw new UserError("No se pudo descargar la imagen.");
  const b = Buffer.from(await r.arrayBuffer());
  if (b.length > 20e6) throw new UserError("La imagen es demasiado grande.");
  return b;
}
