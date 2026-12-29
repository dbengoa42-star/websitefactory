import sanitizeHtml from "sanitize-html";

const TAGS = ["h2", "h3", "h4", "p", "ul", "ol", "li", "strong", "em", "b", "i", "s", "blockquote", "table", "thead", "tbody", "tr", "th", "td", "a", "br", "hr", "code", "pre", "img", "figure", "figcaption"];

type LinkPolicy = { internal?: Set<string>; external?: Set<string> };

/**
 * Limpia HTML de la IA o del editor. Con `links`, elimina además los enlaces a
 * rutas inexistentes o a fuentes que no salieron en la investigación.
 */
export function cleanHtml(html: string, links?: LinkPolicy): string {
  return sanitizeHtml(html, {
    allowedTags: TAGS,
    allowedAttributes: { a: ["href", "rel"], img: ["src", "alt", "width", "height"], th: ["colspan", "rowspan", "scope"], td: ["colspan", "rowspan"] },
    allowedSchemes: ["http", "https", "mailto"],
    allowedSchemesByTag: { img: ["https"] },
    allowProtocolRelative: false,
    transformTags: {
      h1: "h2",
      a: (_t, attribs): sanitizeHtml.Tag => {
        const href = (attribs.href ?? "").trim();
        const external = /^https?:\/\//.test(href);
        const drop = !href || (links?.internal && href.startsWith("/") && !links.internal.has(href.split("#")[0]!)) || (links?.external && external && !links.external.has(href));
        if (drop) return { tagName: "span", attribs: {} };
        return { tagName: "a", attribs: external ? { href, rel: "noopener" } : { href } };
      },
    },
    exclusiveFilter: (f) => (f.tag === "p" && !f.text.trim() && !f.mediaChildren?.length) || (f.tag === "img" && !f.attribs.src),
  }).trim();
}

/** Separa el HTML en bloques de primer nivel, conservando el orden. */
export function topLevelBlocks(html: string): { tag: string; html: string }[] {
  const out: { tag: string; html: string }[] = [];
  const re = /<(\/?)([a-z][a-z0-9]*)\b[^>]*?(\/?)>/gi;
  const VOID = new Set(["br", "hr", "img"]);
  let depth = 0, start = 0, tag = "", m: RegExpExecArray | null;
  const text = (to: number) => {
    const t = html.slice(start, to);
    if (t.trim()) out.push({ tag: "#text", html: t.trim() });
  };
  while ((m = re.exec(html))) {
    const name = m[2]!.toLowerCase();
    const end = m.index + m[0].length;
    if (VOID.has(name) || m[3]) {
      if (depth === 0) {
        text(m.index);
        out.push({ tag: name, html: m[0] });
        start = end;
      }
    } else if (!m[1]) {
      if (depth === 0) {
        text(m.index);
        start = m.index;
        tag = name;
      }
      depth++;
    } else if (depth > 0 && --depth === 0) {
      out.push({ tag, html: html.slice(start, end) });
      start = end;
    }
  }
  text(html.length);
  return out;
}
