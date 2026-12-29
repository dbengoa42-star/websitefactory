import "server-only";
import { stripHtml } from "@/lib/utils";
import { UserError } from "../errors";
import type { Photo } from "./photos";

const API = "https://commons.wikimedia.org/w/api.php";
/** Wikimedia pide un contacto a los clientes automáticos; solo se envía si tú lo configuras. */
export const WIKIMEDIA_HEADERS = { "User-Agent": `AIWebsiteFactory/0.1 (${process.env.WIKIMEDIA_CONTACT || "self-hosted image search"})` };
/** Licencias que permiten uso comercial. Se comparan enteras: «CC BY-NC» y «CC BY-ND» quedan fuera. */
export const COMMERCIAL_LICENSE = /^(cc0( [\d.]+)?|cc by(-sa)?( [\d.,-]+( [a-z]{2,4})?)?|public domain|pdm( [\d.]+)?)$/i;

export async function searchCommons(query: string, limit = 12): Promise<Photo[]> {
  const q = new URLSearchParams({ action: "query", format: "json", generator: "search", gsrnamespace: "6", gsrlimit: "40", gsrsearch: `${query} filetype:bitmap`, prop: "imageinfo", iiprop: "url|size|mime|extmetadata", iiurlwidth: "1280", iiextmetadatafilter: "LicenseShortName|Artist|NonFree" });
  const r = await fetch(`${API}?${q}`, { headers: WIKIMEDIA_HEADERS, signal: AbortSignal.timeout(15_000) }).catch(() => null);
  if (r?.status === 429) throw new UserError("Wikimedia Commons ha limitado las peticiones desde este servidor. Espera unos minutos o configura WIKIMEDIA_CONTACT.");
  if (!r?.ok) throw new UserError("Wikimedia Commons no responde ahora mismo.");
  const json = (await r.json()) as { query?: { pages?: Record<string, { index: number; title: string; imageinfo?: { thumburl?: string; descriptionurl: string; width: number; height: number; mime: string; extmetadata?: Record<string, { value: string }> }[] }> } };
  return Object.values(json.query?.pages ?? {})
    .sort((a, b) => a.index - b.index)
    .flatMap((p) => {
      const i = p.imageinfo?.[0];
      const license = i?.extmetadata?.LicenseShortName?.value ?? "";
      if (!i?.thumburl || !COMMERCIAL_LICENSE.test(license.trim()) || i.extmetadata?.NonFree || !/jpeg|png|webp/.test(i.mime) || i.width < 1000 || i.width < i.height * 1.15) return [];
      const author = stripHtml(i.extmetadata?.Artist?.value ?? "").slice(0, 120) || "Wikimedia Commons";
      return [{ provider: "commons" as const, title: p.title.replace(/^File:|\.\w+$/g, ""), thumb: i.thumburl, url: i.thumburl, pageUrl: i.descriptionurl, license, attribution: `${author}, Wikimedia Commons` }];
    })
    .slice(0, limit);
}
