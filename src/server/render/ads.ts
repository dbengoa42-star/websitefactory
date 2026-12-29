import { PUBLISHER_ID } from "@/lib/site-config";
import { countWords } from "@/lib/utils";
import { topLevelBlocks } from "../site/sanitize";
import { esc } from "./html";
import type { RSlot, SiteData } from "./types";

export const MIN_WORDS_BETWEEN_ADS = 250;
const MAX_BETWEEN = 3;
/** Por debajo de esta extensión el artículo se publica sin anuncios. */
export const MIN_WORDS_FOR_ADS = 300;

const pub = (id: string | null) => (id ? (PUBLISHER_ID.exec(id)?.[1] ?? null) : null);
export const adsClient = (s: SiteData) => { const p = pub(s.publisherId); return p ? `ca-${p}` : null; };

export function adsTxt(s: Pick<SiteData, "publisherId" | "adsTxtExtra">): string {
  const p = pub(s.publisherId);
  return [p && `google.com, ${p}, DIRECT, f08c47fec0942fa0`, s.adsTxtExtra.trim()].filter(Boolean).join("\n") + "\n";
}

export function adUnit(s: SiteData, slot: RSlot | undefined, label: string, preview: boolean): string {
  const client = adsClient(s);
  if (!client || !slot?.enabled) return "";
  // Sin ID de bloque no hay nada que cargar: en la vista previa se enseña el hueco.
  if (!preview && (!s.adsEnabled || !slot.slotId)) return "";
  const inner = preview
    ? `<div class="ph">${esc(label)}${slot.slotId ? "" : " · falta el ID del bloque"}</div>`
    : `<ins class="adsbygoogle" style="display:block" data-ad-client="${client}" data-ad-slot="${esc(slot.slotId)}" data-ad-format="${slot.placement === "SIDEBAR" ? "vertical" : "auto"}" data-full-width-responsive="true"></ins>`;
  return `<aside class="ad ad-${slot.device}" data-device="${slot.device}" aria-label="${esc(label)}"><span>${esc(label)}</span>${inner}</aside>`;
}

/**
 * Coloca los anuncios del cuerpo sin romper la lectura: nunca pegados a otro
 * anuncio, a un encabezado por debajo, ni a una tabla o imagen.
 */
export function placeAds(html: string, inContent: string, between: string, startsWithAd: boolean): string {
  if (!inContent && !between) return html;
  const blocks = topLevelBlocks(html);
  const total = countWords(html);
  if (total < MIN_WORDS_FOR_ADS) return html;
  let since = startsWithAd ? 0 : MIN_WORDS_BETWEEN_ADS / 2;
  let seen = 0, usedIn = false, usedBetween = 0;
  const out: string[] = [];
  blocks.forEach((b, i) => {
    const prev = blocks[i - 1]?.tag;
    const textBefore = prev === "p" || prev === "ul" || prev === "ol" || prev === "blockquote";
    const enoughLeft = total - seen > 120;
    if (textBefore && enoughLeft && since >= MIN_WORDS_BETWEEN_ADS) {
      if (between && b.tag === "h2" && usedBetween < MAX_BETWEEN) {
        out.push(between);
        usedBetween++;
        since = 0;
      } else if (inContent && !usedIn && b.tag === "p") {
        out.push(inContent);
        usedIn = true;
        since = 0;
      }
    }
    out.push(b.html);
    const w = countWords(b.html);
    since += w;
    seen += w;
  });
  return out.join("\n");
}
