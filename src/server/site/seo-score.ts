import type { Faq, Sources } from "@/lib/site-config";
import { countWords, stripHtml } from "@/lib/utils";

export type Check = { id: string; label: string; ok: boolean; weight: number; hint: string };
export type Score = { score: number; checks: Check[] };

export type ScorableArticle = {
  id: string; title: string; slug: string; primaryKeyword: string; metaTitle: string; metaDescription: string; excerpt: string; contentHtml: string;
  faq: Faq; sources: Sources; hasImage: boolean; imageAlt: string; categoryId: string | null;
};

const norm = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9ñ]+/g, " ").trim();
/** Las palabras importantes de la clave aparecen en el texto, sin exigir la frase literal. */
export function covers(text: string, keyword: string) {
  const t = ` ${norm(text)} `;
  const words = norm(keyword).split(" ").filter((w) => w.length > 2);
  if (!words.length) return false;
  return words.filter((w) => t.includes(` ${w}`)).length / words.length >= 0.75;
}

function total(checks: Check[]): Score {
  const max = checks.reduce((n, c) => n + c.weight, 0);
  return { score: max ? Math.round((checks.reduce((n, c) => n + (c.ok ? c.weight : 0), 0) / max) * 100) : 0, checks };
}

/** Puntuación propia de buenas prácticas on-page. No predice posiciones en Google. */
export function scoreArticle(a: ScorableArticle): Score {
  const words = countWords(a.contentHtml);
  const h2 = (a.contentHtml.match(/<h2/g) ?? []).length;
  const internal = (a.contentHtml.match(/<a [^>]*href="\/(?!\/)/g) ?? []).length;
  const external = (a.contentHtml.match(/<a [^>]*href="https?:/g) ?? []).length;
  const first = stripHtml(a.contentHtml).split(" ").slice(0, 120).join(" ");
  const longest = Math.max(0, ...(a.contentHtml.match(/<p>[\s\S]*?<\/p>/g) ?? []).map(countWords));
  const imgs = a.contentHtml.match(/<img\b[^>]*>/g) ?? [];
  const mt = (a.metaTitle || a.title).length, md = a.metaDescription.length;
  const c = (id: string, label: string, ok: boolean, weight: number, hint: string): Check => ({ id, label, ok, weight, hint });
  return total([
    c("keyword", "Palabra clave principal definida", !!a.primaryKeyword, 6, "Indica la búsqueda que resuelve el artículo."),
    c("kw-title", "El título refleja la búsqueda principal", covers(a.metaTitle || a.title, a.primaryKeyword), 10, "Incluye los términos principales en el título de forma natural."),
    c("kw-intro", "La respuesta empieza pronto", covers(first, a.primaryKeyword), 8, "Trata la búsqueda principal en las primeras 120 palabras."),
    c("slug", "URL corta y legible", a.slug.length > 2 && a.slug.length <= 75, 5, "Usa una URL de menos de 75 caracteres."),
    c("meta-title", "Meta title de 25 a 60 caracteres", mt >= 25 && mt <= 60, 8, `Ahora tiene ${mt}.`),
    c("meta-desc", "Meta description de 70 a 160 caracteres", md >= 70 && md <= 160, 8, `Ahora tiene ${md}.`),
    c("length", "Extensión suficiente (600 palabras o más)", words >= 600, 10, `Ahora tiene ${words}. La extensión no posiciona por sí sola: amplía solo si falta información.`),
    c("h2", "Al menos tres secciones con encabezado", h2 >= 3, 8, "Divide el texto en secciones con encabezados descriptivos."),
    c("paragraphs", "Párrafos fáciles de leer", longest <= 130, 5, `El más largo tiene ${longest} palabras.`),
    c("internal", "Enlaza a otros artículos de la web", internal >= 1, 8, "Añade al menos un enlace interno útil."),
    c("sources", "Cita fuentes externas", external >= 1 || a.sources.length >= 1, 10, "Enlaza a las fuentes de los datos importantes."),
    c("image", "Imagen destacada", a.hasImage, 5, "Añade una imagen propia o con licencia."),
    c("alt", "Texto alternativo en las imágenes", (!a.hasImage || !!a.imageAlt) && imgs.every((i) => /alt="[^"]+"/.test(i)), 5, "Describe cada imagen."),
    c("category", "Categoría asignada", !!a.categoryId, 4, "Asigna una categoría."),
  ]);
}

/** Similitud (Jaccard) entre textos con secuencias de cuatro palabras. */
export function similarity(a: string, b: string) {
  const sh = (s: string) => {
    const w = norm(stripHtml(s)).split(" ");
    const out = new Set<string>();
    for (let i = 0; i + 4 <= w.length; i++) out.add(w.slice(i, i + 4).join(" "));
    return out;
  };
  const x = sh(a), y = sh(b);
  if (!x.size || !y.size) return 0;
  let n = 0;
  for (const s of x) if (y.has(s)) n++;
  return n / (x.size + y.size - n);
}

export type Blocker = { id: string; message: string };
/** Motivos por los que un artículo no se puede aprobar. */
export function qualityBlockers(a: ScorableArticle, others: { id: string; title: string; primaryKeyword: string; contentHtml: string }[]): Blocker[] {
  const out: Blocker[] = [];
  const words = countWords(a.contentHtml);
  if (words < 250) out.push({ id: "thin", message: `El artículo tiene ${words} palabras. Por debajo de 250 se considera contenido insuficiente.` });
  if (!a.metaDescription) out.push({ id: "meta", message: "Falta la meta description." });
  if (/\[(PENDIENTE|TODO|COMPLETAR)[^\]]*\]|lorem ipsum/i.test(a.contentHtml)) out.push({ id: "placeholder", message: "Quedan textos provisionales sin completar." });
  for (const o of others) {
    if (o.id === a.id) continue;
    if (a.primaryKeyword && norm(o.primaryKeyword) === norm(a.primaryKeyword)) out.push({ id: "cannibal", message: `«${o.title}» ya cubre la misma palabra clave principal.` });
    const sim = similarity(a.contentHtml, o.contentHtml);
    if (sim > 0.3) out.push({ id: "duplicate", message: `Se parece demasiado a «${o.title}» (${Math.round(sim * 100)} % de coincidencia).` });
  }
  return out;
}

export function scoreSite(s: {
  articleScores: number[]; description: string; hasPages: boolean; hasContact: boolean; categoriesWithArticles: number; hasDomain: boolean; searchConsole: boolean; indexable: boolean; brokenLinks: number; orphanArticles: number;
}): Score {
  const n = s.articleScores.length;
  const avg = n ? s.articleScores.reduce((a, b) => a + b, 0) / n : 0;
  const c = (id: string, label: string, ok: boolean, weight: number, hint: string): Check => ({ id, label, ok, weight, hint });
  return total([
    c("articles", "Media de los artículos de 75 o más", avg >= 75, 30, n ? `La media actual es ${Math.round(avg)}.` : "Todavía no hay artículos aprobados."),
    c("description", "Descripción de la portada", s.description.length >= 70 && s.description.length <= 160, 10, "Escribe entre 70 y 160 caracteres."),
    c("indexable", "La web permite la indexación", s.indexable, 15, "Actívala en SEO cuando la web esté lista."),
    c("domain", "Dominio propio verificado", s.hasDomain, 10, "Conéctalo en Publicación."),
    c("pages", "Páginas informativas y legales completas", s.hasPages && s.hasContact, 10, "Completa Sobre nosotros, Contacto y los textos legales."),
    c("structure", "Al menos dos categorías con artículos", s.categoriesWithArticles >= 2, 5, "Reparte los artículos por categorías."),
    c("links", "Sin enlaces internos rotos", s.brokenLinks === 0, 10, `Hay ${s.brokenLinks} enlaces rotos.`),
    c("orphans", "Todos los artículos reciben algún enlace", n > 0 && s.orphanArticles === 0, 5, `${s.orphanArticles} artículos no reciben enlaces desde el texto de otros.`),
    c("gsc", "Search Console conectada", s.searchConsole, 5, "Conecta Google y elige la propiedad."),
  ]);
}
