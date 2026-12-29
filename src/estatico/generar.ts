import { cp, mkdir, readdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import sharp from "sharp";
import { z } from "zod";
import { brandSchema, faqSchema, footerSchema, hex, legalSchema, navSchema, PUBLISHER_ID, seoSchema, sourcesSchema, themeSchema } from "@/lib/site-config";
import { countWords } from "@/lib/utils";
import { categoryPath, renderSite, usedFonts, type ImageData, type RArticle, type RenderedFile, type RPage, type SiteData } from "@/server/render";
import { siteUI } from "@/server/site/i18n";
import { legalDocs, PENDING } from "@/server/site/legal";
import { qualityBlockers, scoreArticle, type ScorableArticle } from "@/server/site/seo-score";

/**
 * Genera una web estática a partir de una carpeta de `webs/`, sin base de datos,
 * sin servidor y sin clave de API: Claude escribe los archivos y esto los monta.
 */
export const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const slug = z.string().max(75).regex(SLUG, "Usa minúsculas, números y guiones");
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Usa AAAA-MM-DD").transform((d) => new Date(`${d}T08:00:00Z`)).refine((d) => !Number.isNaN(+d), "La fecha no existe");
const text = z.string().trim();

const webSchema = z.strictObject({
  nombre: text.min(1).max(80),
  lema: text.max(120).default(""),
  descripcion: text.min(1).max(200),
  /** Dirección pública, sin barra final. Vale una gratuita como https://nombre.pages.dev */
  direccion: z.string().regex(/^https:\/\/[a-z0-9.-]+$/, "Escribe https://… sin barra final"),
  idioma: z.enum(["es", "en", "pt", "fr", "de", "it"]).default("es"),
  pais: z.string().regex(/^[A-Z]{2}$/).default("ES"),
  tema: themeSchema.partial().extend({ primary: hex.optional() }).default({}),
  marca: brandSchema.partial().default({}),
  menu: navSchema.default([]),
  pie: footerSchema.partial().default({}),
  seo: seoSchema.pick({ titleSuffix: true, verificationTag: true, twitter: true }).partial().default({}),
  titular: legalSchema.partial().default({}),
  textosLegalesRevisados: z.boolean().default(false),
  categorias: z.array(z.strictObject({ nombre: text.min(1), slug, descripcion: text.default("") })).default([]),
  imagenes: z.record(z.string().regex(/^[\w-]+$/), z.strictObject({ archivo: z.string().regex(/^[\w.-]+$/), alt: text.min(1), autor: text.optional(), licencia: text.optional(), origen: z.url({ protocol: /^https?$/ }).optional(), ia: z.boolean().default(false) })).default({}),
  redirecciones: z.array(z.strictObject({ de: z.string().regex(/^\/[\w/-]+$/), a: z.string().regex(/^\/[\w/-]*$/) })).default([]),
  anuncios: z.strictObject({ editor: z.string().regex(PUBLISHER_ID, "Formato pub-0000000000000000").nullable().default(null), activos: z.boolean().default(false) }).default({ editor: null, activos: false }),
});

const pageMeta = z.strictObject({ tipo: z.enum(["HOME", "ABOUT", "CONTACT", "CUSTOM"]).default("CUSTOM"), titulo: text.min(1), metaTitulo: text.default(""), metaDescripcion: text.default(""), actualizado: day });
const articleMeta = z.strictObject({
  titulo: text.min(1), entradilla: text.min(1), metaTitulo: text.default(""), metaDescripcion: text.default(""), clave: text.min(1), claves: z.array(text).default([]),
  categoria: slug.nullable().default(null), imagen: z.string().nullable().default(null), autor: text.default(""), publicado: day, actualizado: day.optional(),
  faq: faqSchema.default([]), fuentes: sourcesSchema.default([]),
  /** Un borrador se ve en la vista previa, pero nunca se publica. */
  borrador: z.boolean().default(true),
});

export type Problem = { where: string; message: string };
export class WebError extends Error {
  constructor(public problems: Problem[]) { super(problems.map((p) => `${p.where}: ${p.message}`).join("\n")); }
}

function parse<T extends z.ZodType>(schema: T, value: unknown, where: string): z.output<T> {
  const r = schema.safeParse(value);
  if (r.success) return r.data;
  throw new WebError(r.error.issues.map((i) => ({ where: [where, i.path.join(".")].filter(Boolean).join(" · "), message: i.message })));
}
function json(raw: string, where: string): unknown {
  try { return JSON.parse(raw); } catch (e) { throw new WebError([{ where, message: `El JSON no es válido: ${(e as Error).message}` }]); }
}

/** Cada página es HTML precedido de sus datos: `<!--{ … }-->`. */
async function readDocs<T extends z.ZodType>(dir: string, schema: T) {
  const names = (await readdir(dir).catch(() => [] as string[])).filter((n) => n.endsWith(".html")).sort();
  return Promise.all(names.map(async (n) => {
    const where = `${path.basename(dir)}/${n}`, name = n.slice(0, -5);
    const m = /^\s*<!--\s*(\{[\s\S]*?\})\s*-->/.exec(await readFile(path.join(dir, n), "utf8"));
    if (!m) throw new WebError([{ where, message: "Debe empezar con sus datos en un comentario <!--{ … }-->" }]);
    if (!SLUG.test(name)) throw new WebError([{ where, message: "El nombre del archivo es la dirección: usa minúsculas, números y guiones" }]);
    return { slug: name, meta: parse(schema, json(m[1]!, where), where), html: m.input.slice(m[0].length).trim() };
  }));
}

export type BuildOptions = { publish: boolean; now?: Date };
export type Build = { data: SiteData; files: RenderedFile[]; blockers: Problem[]; advice: Problem[]; scores: { slug: string; score: number }[]; media: { id: string; w: number; data: Buffer }[]; skipped: string[] };

export async function buildWeb(dir: string, o: BuildOptions): Promise<Build> {
  const now = o.now ?? new Date();
  const web = parse(webSchema, json(await readFile(path.join(dir, "web.json"), "utf8"), "web.json"), "web.json");
  const docs = await readDocs(path.join(dir, "articulos"), articleMeta);
  const extra = await readDocs(path.join(dir, "paginas"), pageMeta);
  const ui = siteUI(web.idioma);
  const blockers: Problem[] = [], advice: Problem[] = [];

  const media: Build["media"] = [], images = new Map<string, ImageData>();
  for (const [id, i] of Object.entries(web.imagenes)) {
    const src = await readFile(path.join(dir, "imagenes", i.archivo)).catch(() => { throw new WebError([{ where: `imagenes.${id}`, message: `No existe imagenes/${i.archivo}` }]); });
    const { width = 0, height = 0 } = await sharp(src).rotate().metadata().then((m) => (m.orientation && m.orientation > 4 ? { width: m.height, height: m.width } : m));
    const small = [480, 800, 1200].filter((w) => w <= width);
    const widths: ImageData["widths"] = [];
    for (const w of small.length ? small : [width]) {
      const { data, info } = await sharp(src).rotate().resize({ width: w }).webp({ quality: 78 }).toBuffer({ resolveWithObject: true });
      media.push({ id, w: info.width, data });
      widths.push({ w: info.width, h: info.height });
    }
    if (!height) advice.push({ where: `imagenes.${id}`, message: "No se han podido leer sus medidas." });
    images.set(id, { id, widths, alt: i.alt, attribution: i.autor ?? null, license: i.licencia ?? null, sourceUrl: i.origen ?? null, ai: i.ia });
  }

  const skipped: string[] = [];
  const kept = docs.filter((d) => {
    const why = d.meta.borrador ? "borrador" : d.meta.publicado > now ? "fecha futura" : "";
    if (!o.publish || !why) return true;
    skipped.push(`${d.slug} (${why})`);
    return false;
  });
  const articles = kept.map(({ slug: s, meta: m, html }): RArticle => {
    if (m.categoria && !web.categorias.some((c) => c.slug === m.categoria)) blockers.push({ where: s, message: `La categoría «${m.categoria}» no está en web.json.` });
    if (m.imagen && !images.has(m.imagen)) blockers.push({ where: s, message: `La imagen «${m.imagen}» no está en web.json.` });
    const image = m.imagen ? images.get(m.imagen) ?? null : null;
    return { id: s, slug: s, title: m.titulo, excerpt: m.entradilla, contentHtml: html, metaTitle: m.metaTitulo, metaDescription: m.metaDescripcion, faq: m.faq, sources: m.fuentes, categorySlug: m.categoria, image, imageAlt: image?.alt ?? "", authorName: m.autor, publishedAt: m.publicado, updatedAt: m.actualizado ?? m.publicado, keywords: [m.clave, ...m.claves] };
  });

  const legal = legalSchema.parse(web.titular);
  const ads = web.anuncios.activos && !!web.anuncios.editor;
  const law = legalDocs(web.idioma, { siteName: web.nombre, legal, ads, analytics: false, googleCmp: true, contactForm: false });
  const own = extra.map(({ slug: s, meta: m, html }): RPage => ({ type: m.tipo, title: m.titulo, slug: m.tipo === "HOME" ? "" : s, contentHtml: html, metaTitle: m.metaTitulo, metaDescription: m.metaDescripcion, updatedAt: m.actualizado }));
  const newest = [...own, ...articles].reduce((d, x) => (x.updatedAt > d ? x.updatedAt : d), new Date(0));
  const pages: RPage[] = [
    ...own,
    ...(own.some((p) => p.type === "CONTACT") ? [] : [{ type: "CONTACT" as const, title: ui.contact, slug: ui.slugs.contact, contentHtml: "", metaTitle: "", metaDescription: "", updatedAt: newest }]),
    ...(["LEGAL", "PRIVACY", "COOKIES"] as const).map((type): RPage => ({ type, title: law[type].title, slug: law[type].slug, contentHtml: law[type].html, metaTitle: "", metaDescription: "", updatedAt: newest })),
  ];

  const data: SiteData = {
    id: path.basename(dir), name: web.nombre, tagline: web.lema, description: web.descripcion, language: web.idioma, country: web.pais,
    theme: themeSchema.parse(web.tema), brand: brandSchema.parse(web.marca), footer: footerSchema.parse(web.pie), legal,
    nav: web.menu.length ? web.menu : web.categorias.filter((c) => articles.some((a) => a.categorySlug === c.slug)).slice(0, 5).map((c) => ({ label: c.nombre, href: categoryPath(c.slug) })),
    seo: seoSchema.parse({ ...web.seo, indexable: o.publish }), categories: web.categorias.filter((c) => !o.publish || articles.some((a) => a.categorySlug === c.slug)).map((c) => ({ name: c.nombre, slug: c.slug, description: c.descripcion })),
    pages, articles, images, slots: [], redirects: web.redirecciones.map((r) => ({ from: r.de, to: r.a })),
    publisherId: web.anuncios.editor, adsEnabled: ads, autoAds: ads, consentMode: "GOOGLE_CMP", adsTxtExtra: "", gaMeasurementId: null,
  };
  const files = renderSite(data, { origin: web.direccion, apiOrigin: "", preview: !o.publish, contactEmail: legal.email });

  // Comprobaciones: lo que impide publicar y lo que solo conviene mejorar.
  const seen = new Set<string>();
  for (const f of files) { if (seen.has(f.path)) blockers.push({ where: f.path, message: "Dos páginas usan la misma dirección." }); seen.add(f.path); }
  const statics = await readdir(path.join(dir, "estatico"), { recursive: true }).catch(() => [] as string[]);
  for (const s of statics) { const p = `/${s.split(path.sep).join("/")}`; if (seen.has(p) || seen.has(p.replace(/\.html$/, ""))) blockers.push({ where: `estatico${p}`, message: "Taparía un archivo generado." }); seen.add(p); }
  for (const x of [...articles, ...own]) for (const m of x.contentHtml.matchAll(/(?:href|src)="(\/(?!\/)[^"#?]*)/g))
    if (!m[1]!.startsWith("/media/") && !seen.has(m[1]!)) (docs.some((d) => `/${d.slug}` === m[1]) ? advice : blockers).push({ where: x.slug || "portada", message: docs.some((d) => `/${d.slug}` === m[1]) ? `Enlaza a ${m[1]}, que aún no se publica: saldrá como texto.` : `Enlace roto: ${m[1]}` });
  for (const x of [...articles, ...own]) for (const m of x.contentHtml.matchAll(/src="\/media\/([\w-]+)-\d+\.webp"/g)) if (!images.has(m[1]!)) blockers.push({ where: x.slug || "portada", message: `La imagen «${m[1]}» no está en web.json.` });

  const scorable: ScorableArticle[] = kept.map((d, i) => ({ id: d.slug, title: d.meta.titulo, slug: d.slug, primaryKeyword: d.meta.clave, metaTitle: d.meta.metaTitulo, metaDescription: d.meta.metaDescripcion, excerpt: d.meta.entradilla, contentHtml: d.html, faq: d.meta.faq, sources: d.meta.fuentes, hasImage: !!articles[i]!.image, imageAlt: articles[i]!.imageAlt, categoryId: d.meta.categoria }));
  const scores = scorable.map((a) => {
    for (const b of qualityBlockers(a, scorable)) blockers.push({ where: a.slug, message: b.message });
    const s = scoreArticle(a);
    for (const c of s.checks) if (!c.ok) advice.push({ where: a.slug, message: `${c.label}. ${c.hint}` });
    if (!a.sources.length) blockers.push({ where: a.slug, message: "No cita ninguna fuente." });
    return { slug: a.slug, score: s.score };
  });
  if (!articles.length) blockers.push({ where: "articulos", message: "No hay ningún artículo listo para publicar." });
  if (countWords(own.find((p) => p.type === "ABOUT")?.contentHtml ?? "") < 80) blockers.push({ where: "paginas", message: "Falta una página de tipo ABOUT que explique quién hace la web y cómo." });
  for (const p of [...own, ...pages]) if (p.contentHtml.includes(PENDING)) { blockers.push({ where: "web.json · titular", message: "Faltan datos del titular: nombre, NIF, dirección y correo." }); break; }
  if (!web.textosLegalesRevisados) blockers.push({ where: "web.json", message: "Nadie ha confirmado que ha revisado los textos legales (textosLegalesRevisados)." });
  return { data, files, blockers, advice, scores, media, skipped };
}

const diskPath = (f: RenderedFile) => (f.path === "/" ? "index.html" : f.contentType.startsWith("text/html") ? `${f.path.slice(1)}.html` : f.path.slice(1));

/** Escribe la carpeta lista para subir. Si algo impide publicar, no toca nada. */
export async function writeWeb(root: string, name: string, b: Build, o: BuildOptions): Promise<string> {
  if (!SLUG.test(name)) throw new WebError([{ where: name, message: "Nombre de carpeta no válido" }]);
  if (o.publish && b.blockers.length) throw new WebError(b.blockers);
  const out = path.join(root, o.publish ? "publicado" : "out", name);
  const put = async (rel: string, body: string | Buffer) => { const p = path.join(out, rel); await mkdir(path.dirname(p), { recursive: true }); await writeFile(p, body); };
  await rm(out, { recursive: true, force: true });
  await mkdir(out, { recursive: true });
  await cp(path.join(root, "webs", name, "estatico"), out, { recursive: true }).catch((e: NodeJS.ErrnoException) => { if (e.code !== "ENOENT") throw e; });
  for (const f of b.files) if (!f.location) await put(diskPath(f), f.body);
  for (const m of b.media) await put(`media/${m.id}-${m.w}.webp`, m.data);
  for (const f of usedFonts(b.data)) await put(`fonts/${f}.woff2`, await readFile(path.join(root, "public/site-fonts", `${f}.woff2`)));
  // Formato de Cloudflare Pages.
  const moved = b.files.filter((f) => f.location);
  if (moved.length) await put("_redirects", moved.map((f) => `${f.path} ${f.location} 301`).join("\n") + "\n");
  await put("_headers", `/*\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n${o.publish ? "" : "  X-Robots-Tag: noindex\n"}/fonts/*\n  Cache-Control: public, max-age=31536000, immutable\n`);
  return out;
}
