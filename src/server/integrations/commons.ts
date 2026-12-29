import "server-only";
import { stripHtml } from "@/lib/utils";
import { UserError } from "../errors";

const API = "https://commons.wikimedia.org/w/api.php";
/** Wikimedia pide un contacto a los clientes automáticos; solo se envía si tú lo configuras. */
const UA = { "User-Agent": `AIWebsiteFactory/0.1 (${process.env.WIKIMEDIA_CONTACT || "self-hosted image search"})` };
/** Licencias que permiten uso comercial. */
const OK = /^(cc0|cc by(-sa)? [\d.]+|cc by(-sa)?|public domain|pdm)/i;

export type CommonsImage = { title: string; thumb: string; url: string; pageUrl: string; license: string; attribution: string };

export async function searchCommons(query: string, limit = 12): Promise<CommonsImage[]> {
  const q = new URLSearchParams({ action: "query", format: "json", generator: "search", gsrnamespace: "6", gsrlimit: "40", gsrsearch: `${query} filetype:bitmap`, prop: "imageinfo", iiprop: "url|size|mime|extmetadata", iiurlwidth: "1280", iiextmetadatafilter: "LicenseShortName|Artist|NonFree" });
  const r = await fetch(`${API}?${q}`, { headers: UA, signal: AbortSignal.timeout(15_000) }).catch(() => null);
  if (r?.status === 429) throw new UserError("Wikimedia Commons ha limitado las peticiones desde este servidor. Espera unos minutos o configura WIKIMEDIA_CONTACT.");
  if (!r?.ok) throw new UserError("Wikimedia Commons no responde ahora mismo.");
  const json = (await r.json()) as { query?: { pages?: Record<string, { index: number; title: string; imageinfo?: { thumburl?: string; descriptionurl: string; width: number; height: number; mime: string; extmetadata?: Record<string, { value: string }> }[] }> } };
  return Object.values(json.query?.pages ?? {})
    .sort((a, b) => a.index - b.index)
    .flatMap((p) => {
      const i = p.imageinfo?.[0];
      const license = i?.extmetadata?.LicenseShortName?.value ?? "";
      if (!i?.thumburl || !OK.test(license) || i.extmetadata?.NonFree || !/jpeg|png|webp/.test(i.mime) || i.width < 1000 || i.width < i.height * 1.15) return [];
      const author = stripHtml(i.extmetadata?.Artist?.value ?? "").slice(0, 120) || "Wikimedia Commons";
      return [{ title: p.title.replace(/^File:|\.\w+$/g, ""), thumb: i.thumburl, url: i.thumburl, pageUrl: i.descriptionurl, license, attribution: `${author}, Wikimedia Commons` }];
    })
    .slice(0, limit);
}

export async function downloadCommons(url: string): Promise<Buffer> {
  const u = new URL(url);
  // Solo el servidor de archivos de Wikimedia: evita que se use como proxy hacia la red interna.
  if (u.protocol !== "https:" || u.hostname !== "upload.wikimedia.org") throw new UserError("Origen de imagen no permitido.");
  const r = await fetch(u, { headers: UA, redirect: "error", signal: AbortSignal.timeout(30_000) }).catch(() => null);
  if (!r?.ok) throw new UserError("No se pudo descargar la imagen.");
  const b = Buffer.from(await r.arrayBuffer());
  if (b.length > 20e6) throw new UserError("La imagen es demasiado grande.");
  return b;
}
