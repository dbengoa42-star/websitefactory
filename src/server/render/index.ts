import { FONTS } from "@/lib/site-config";
import { countWords, slugify, stripHtml } from "@/lib/utils";
import { siteUI } from "../site/i18n";
import { adsTxt, adUnit, MIN_WORDS_FOR_ADS, placeAds } from "./ads";
import { siteCss } from "./css";
import { esc, jsonScript } from "./html";
import { logoSymbol } from "./logo";
import { bodyScripts, consentPlan, headScripts } from "./scripts";
import type { ImageData, RArticle, RenderedFile, RenderOptions, RPage, SiteData } from "./types";

export type * from "./types";
const PER_PAGE = 24;
export const categoryPath = (slug: string) => `/c/${slug}`;
export const mediaPath = (id: string, w: number) => `/media/${id}-${w}.webp`;

export function renderSite(s: SiteData, o: RenderOptions): RenderedFile[] {
  return new Renderer(s, o).all();
}

type Crumb = { name: string; path: string };

class Renderer {
  private ui;
  private base: string;
  private css: string;
  private date: Intl.DateTimeFormat;
  private articles: RArticle[];
  private live: Set<string>;

  constructor(private s: SiteData, private o: RenderOptions) {
    this.ui = siteUI(s.language);
    this.base = o.basePath ?? "";
    this.css = siteCss(s.theme, this.base);
    this.date = new Intl.DateTimeFormat(s.language, { dateStyle: "long", timeZone: "UTC" });
    this.articles = [...s.articles].sort((a, b) => +b.publishedAt - +a.publishedAt);
    this.live = new Set(["/", ...s.pages.map((p) => `/${p.slug}`), ...s.articles.map((a) => `/${a.slug}`), ...s.categories.map((c) => categoryPath(c.slug)), ...s.redirects.map((r) => r.from)]);
  }

  private abs = (path: string) => this.o.origin + (path === "/" ? "/" : path);
  private u = (href: string) => esc(href.startsWith("/") ? (this.base + href).replace(/(.)\/$/, "$1") || "/" : href);

  /** Rutas internas del contenido: prefijo de vista previa e imágenes adaptables. */
  private content(html: string) {
    return html
      // Los enlaces a artículos aún sin publicar se muestran como texto y se activan solos al publicarlos.
      .replace(/<a\b[^>]*href="(\/(?!\/)[^"#?]*)[^"]*"[^>]*>([\s\S]*?)<\/a>/g, (m, path: string, text: string) => (this.live.has(path) ? m : text))
      .replace(/<p>\s*(<img\b[^>]*>)\s*<\/p>/g, "$1")
      .replace(/<img\b([^>]*?)\bsrc="\/media\/([\w-]+)-(\d+)\.webp"([^>]*)>/g, (_m, a: string, id: string, _w, b: string) => {
        const img = this.s.images.get(id);
        const alt = /alt="([^"]*)"/.exec(a + b)?.[1] ?? "";
        if (!img) return "";
        const tag = this.img(img, "(max-width:760px) 100vw, 720px", false, alt), credit = this.credit(img);
        return credit ? `<figure>${tag}${credit}</figure>` : tag;
      })
      .replace(/<img(?![^>]*\bloading=)/g, '<img loading="lazy" decoding="async"')
      .replace(/href="\/(?!\/)/g, `href="${this.base}/`)
      .replace(/<table>/g, '<div class="tb"><table>')
      .replace(/<\/table>/g, "</table></div>");
  }

  private credit(i: ImageData | null): string {
    const { ui } = this;
    if (i?.ai) return `<figcaption>${esc(ui.aiImage)}</figcaption>`;
    if (!i?.attribution) return "";
    return `<figcaption>${esc(ui.image)}: ${i.sourceUrl ? `<a href="${esc(i.sourceUrl)}" rel="noopener nofollow">${esc(i.attribution)}</a>` : esc(i.attribution)}${i.license ? ` (${esc(i.license)})` : ""}</figcaption>`;
  }

  /** `alt` ya viene escapado. */
  private img(i: ImageData, sizes: string, eager: boolean, alt: string) {
    const last = i.widths.at(-1)!;
    return `<img src="${this.base}${mediaPath(i.id, last.w)}" srcset="${i.widths.map((v) => `${this.base}${mediaPath(i.id, v.w)} ${v.w}w`).join(", ")}" sizes="${sizes}" width="${last.w}" height="${last.h}" alt="${alt}" decoding="async" ${eager ? 'fetchpriority="high"' : 'loading="lazy"'}>`;
  }

  private org() {
    return { "@type": "Organization", "@id": `${this.o.origin}/#org`, name: this.s.name, url: `${this.o.origin}/`, logo: { "@type": "ImageObject", url: this.abs("/logo.svg") } };
  }

  private page(p: { path: string; title: string; description: string; body: string; type?: "article" | "website"; image?: ImageData | null; crumbs?: Crumb[]; ld?: object[]; noindex?: boolean; article?: RArticle; prev?: string; next?: string }): string {
    const { s, ui } = this;
    const title = p.path === "/" || !s.seo.titleSuffix || p.title.includes(s.name) ? p.title : `${p.title} | ${s.name}`;
    const url = this.abs(p.path);
    const og = p.image ? this.abs(mediaPath(p.image.id, p.image.widths.at(-1)!.w)) : null;
    const crumbs = p.crumbs ? [{ name: ui.home, path: "/" }, ...p.crumbs] : null;
    const graph: object[] = [this.org(), ...(p.ld ?? [])];
    if (crumbs) graph.push({ "@type": "BreadcrumbList", itemListElement: crumbs.map((c, i) => ({ "@type": "ListItem", position: i + 1, name: c.name, item: this.abs(c.path) })) });
    const noindex = p.noindex || !s.seo.indexable || this.o.preview;
    const plan = consentPlan(s);
    const footerLinks = [
      ...s.footer.links,
      ...s.pages.filter((x) => x.type !== "HOME" && x.type !== "CUSTOM").map((x) => ({ label: x.title, href: `/${x.slug}` })),
    ].filter((l, i, all) => all.findIndex((m) => m.href === l.href) === i);
    return `<!doctype html>
<html lang="${esc(s.language)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title><meta name="description" content="${esc(p.description)}">
<meta name="robots" content="${noindex ? "noindex,follow" : "index,follow,max-image-preview:large"}">${p.path === "/404" ? "" : `<link rel="canonical" href="${esc(url)}">`}
${p.prev ? `<link rel="prev" href="${esc(this.abs(p.prev))}">` : ""}${p.next ? `<link rel="next" href="${esc(this.abs(p.next))}">` : ""}
<meta property="og:type" content="${p.type ?? "website"}"><meta property="og:site_name" content="${esc(s.name)}"><meta property="og:title" content="${esc(p.title)}"><meta property="og:description" content="${esc(p.description)}"><meta property="og:url" content="${esc(url)}"><meta property="og:locale" content="${s.language}_${s.country}">${og ? `<meta property="og:image" content="${esc(og)}"><meta property="og:image:alt" content="${esc(p.article?.imageAlt || p.title)}">` : ""}
${p.article ? `<meta property="article:published_time" content="${p.article.publishedAt.toISOString()}"><meta property="article:modified_time" content="${p.article.updatedAt.toISOString()}">` : ""}
<meta name="twitter:card" content="${og ? "summary_large_image" : "summary"}"><meta name="twitter:title" content="${esc(p.title)}"><meta name="twitter:description" content="${esc(p.description)}">${og ? `<meta name="twitter:image" content="${esc(og)}">` : ""}${s.seo.twitter ? `<meta name="twitter:site" content="${esc(s.seo.twitter)}">` : ""}
${s.seo.verificationTag ? `<meta name="google-site-verification" content="${esc(s.seo.verificationTag)}">` : ""}<meta name="theme-color" content="${s.theme.primary}">
<link rel="icon" href="${this.base}/logo.svg" type="image/svg+xml"><link rel="alternate" type="application/rss+xml" title="${esc(s.name)}" href="${this.base}/feed.xml">
<link rel="preload" href="${this.base}/fonts/${s.theme.bodyFont}.woff2" as="font" type="font/woff2" crossorigin>
<style>${this.css}</style>
<script type="application/ld+json">${jsonScript({ "@context": "https://schema.org", "@graph": graph })}</script>
${this.o.preview ? "" : headScripts(s)}</head><body>
<a class="skip" href="#main">${esc(ui.skip)}</a>
<header class="hd"><div class="w"><a class="lg" href="${this.base}/" aria-label="${esc(s.name)}">${logoSymbol(s.brand, s.theme, s.name)}${s.brand.showName ? `<span>${esc(s.name)}</span>` : ""}</a><button class="bt o mb" id="mb" aria-expanded="false" aria-controls="nv">${esc(ui.menu)}</button><nav class="nv" id="nv" aria-label="${esc(ui.menu)}">${s.nav.map((l) => `<a href="${this.u(l.href)}"${l.href === p.path ? ' aria-current="page"' : ""}>${esc(l.label)}</a>`).join("")}</nav></div></header>
<main id="main">${crumbs ? `<div class="w"><nav class="bc" aria-label="Breadcrumb"><ol>${crumbs.map((c, i) => `<li>${i === crumbs.length - 1 ? `<span aria-current="page">${esc(c.name)}</span>` : `<a href="${this.u(c.path)}">${esc(c.name)}</a>`}</li>`).join("")}</ol></nav></div>` : ""}${p.body}</main>
<footer class="ft"><div class="w">${s.footer.text ? `<p style="margin:0">${esc(s.footer.text)}</p>` : ""}<nav aria-label="Footer">${footerLinks.map((l) => `<a href="${this.u(l.href)}">${esc(l.label)}</a>`).join("")}${plan.ads || plan.ga ? `<button type="button" id="cp">${esc(ui.cookiePrefs)}</button>` : ""}</nav><span>© ${new Date().getUTCFullYear()} ${esc(s.name)}</span></div></footer>
${bodyScripts(s, ui, !!this.o.preview)}</body></html>`;
  }

  private card(a: RArticle, h: "h2" | "h3", eager = false) {
    const cat = this.s.categories.find((c) => c.slug === a.categorySlug);
    return `<article class="card">${a.image ? `<div class="im">${this.img(a.image, "(max-width:700px) 100vw, 370px", eager, "")}</div>` : ""}${cat ? `<span class="tg">${esc(cat.name)}</span>` : ""}<${h}><a href="${this.u(`/${a.slug}`)}">${esc(a.title)}</a></${h}><p>${esc(a.excerpt)}</p></article>`;
  }
  private cards = (list: RArticle[], h: "h2" | "h3", first = false) => `<div class="cards ${this.s.theme.layout}">${list.map((a, i) => this.card(a, h, first && i === 0)).join("")}</div>`;

  private home(): RenderedFile {
    const { s, ui } = this;
    const p = s.pages.find((x) => x.type === "HOME");
    const cats = s.categories.filter((c) => this.articles.some((a) => a.categorySlug === c.slug));
    const body = `<div class="hero"><div class="w"><h1>${esc(s.tagline || s.name)}</h1>${p?.contentHtml ? this.content(p.contentHtml) : ""}</div></div><div class="w">
<section aria-labelledby="ult"><div class="st"><h2 id="ult">${esc(ui.latest)}</h2></div>${this.articles.length ? this.cards(this.articles.slice(0, 13), "h3", true) : `<p>${esc(ui.empty)}</p>`}</section>
${cats.length ? `<section aria-labelledby="cat"><div class="st"><h2 id="cat">${esc(ui.categories)}</h2></div><div class="cats">${cats.map((c) => `<a href="${this.u(categoryPath(c.slug))}"><strong>${esc(c.name)}</strong><span>${esc(c.description)}</span></a>`).join("")}</div></section>` : ""}</div>`;
    return this.html("/", {
      path: "/", title: p?.metaTitle || (s.tagline ? `${s.name}: ${s.tagline}` : s.name), description: p?.metaDescription || s.description, body, image: this.articles[0]?.image,
      ld: [{ "@type": "WebSite", "@id": `${this.o.origin}/#web`, url: `${this.o.origin}/`, name: s.name, description: s.description, inLanguage: s.language, publisher: { "@id": `${this.o.origin}/#org` } }],
    });
  }

  private html(path: string, p: Parameters<Renderer["page"]>[0], status?: number): RenderedFile {
    return { path, contentType: "text/html; charset=utf-8", body: this.page(p), status };
  }

  private categories(): RenderedFile[] {
    return this.s.categories.flatMap((c) => {
      const list = this.articles.filter((a) => a.categorySlug === c.slug);
      const pages = Math.max(1, Math.ceil(list.length / PER_PAGE));
      const pathOf = (n: number) => categoryPath(c.slug) + (n > 1 ? `/${n}` : "");
      return Array.from({ length: pages }, (_, i) => {
        const n = i + 1;
        const links = Array.from({ length: pages }, (_, k) => (k + 1 === n ? `<span aria-current="page">${n}</span>` : `<a href="${this.u(pathOf(k + 1))}">${k + 1}</a>`));
        return this.html(pathOf(n), {
          path: pathOf(n), title: n > 1 ? `${c.name} (${n})` : c.name, description: c.description || `${c.name}. ${this.s.description}`.slice(0, 155),
          crumbs: [{ name: c.name, path: categoryPath(c.slug) }], noindex: !list.length, prev: n > 1 ? pathOf(n - 1) : undefined, next: n < pages ? pathOf(n + 1) : undefined,
          body: `<div class="w"><header class="ah"><h1>${esc(c.name)}</h1>${c.description ? `<p class="ex">${esc(c.description)}</p>` : ""}</header>${list.length ? this.cards(list.slice(i * PER_PAGE, n * PER_PAGE), "h2", true) : `<p>${esc(this.ui.empty)}</p>`}${pages > 1 ? `<nav class="nv" style="margin-top:2rem;display:flex" aria-label="Paginación">${links.join("")}</nav>` : ""}</div>`,
        });
      });
    });
  }

  private related(a: RArticle) {
    const kw = new Set(a.keywords.flatMap((k) => k.toLowerCase().split(/\s+/)).filter((w) => w.length > 3));
    return this.articles
      .filter((b) => b.id !== a.id)
      .map((b) => ({ b, n: (b.categorySlug && b.categorySlug === a.categorySlug ? 3 : 0) + b.keywords.flatMap((k) => k.toLowerCase().split(/\s+/)).filter((w) => kw.has(w)).length }))
      .sort((x, y) => y.n - x.n || +y.b.publishedAt - +x.b.publishedAt)
      .slice(0, 3)
      .map((x) => x.b);
  }

  private article(a: RArticle): RenderedFile {
    const { s, ui, o } = this;
    const path = `/${a.slug}`;
    const words = countWords(a.contentHtml);
    const showAds = words >= MIN_WORDS_FOR_ADS;
    const slot = (pl: string) => (showAds ? adUnit(s, s.slots.find((x) => x.placement === pl), ui.ad, !!o.preview) : "");
    const below = slot("BELOW_TITLE"), side = slot("SIDEBAR"), end = slot("END");
    const toc: { id: string; text: string }[] = [];
    const ids = new Set<string>();
    const anchored = a.contentHtml.replace(/<h2>([\s\S]*?)<\/h2>/g, (_m, inner: string) => {
      const text = stripHtml(inner);
      let id = slugify(text) || "s";
      while (ids.has(id)) id += "-2";
      ids.add(id);
      toc.push({ id, text });
      return `<h2 id="${id}">${inner}</h2>`;
    });
    const body = placeAds(this.content(anchored), slot("IN_CONTENT"), slot("BETWEEN_SECTIONS"), !!below);
    const cat = s.categories.find((c) => c.slug === a.categorySlug);
    const rel = this.related(a);
    const updated = +a.updatedAt - +a.publishedAt > 864e5;
    const credit = this.credit(a.image);
    const ld: object[] = [{
      "@type": "Article", headline: a.title.slice(0, 110), description: a.metaDescription || a.excerpt, inLanguage: s.language, mainEntityOfPage: this.abs(path),
      datePublished: a.publishedAt.toISOString(), dateModified: a.updatedAt.toISOString(), wordCount: words, publisher: { "@id": `${o.origin}/#org` },
      author: a.authorName ? { "@type": "Person", name: a.authorName } : { "@id": `${o.origin}/#org` },
      ...(a.image ? { image: [this.abs(mediaPath(a.image.id, a.image.widths.at(-1)!.w))] } : {}), ...(cat ? { articleSection: cat.name } : {}),
    }];
    if (a.faq.length) ld.push({ "@type": "FAQPage", mainEntity: a.faq.map((f) => ({ "@type": "Question", name: f.question, acceptedAnswer: { "@type": "Answer", text: f.answer } })) });
    return this.html(path, {
      path, title: a.metaTitle || a.title, description: a.metaDescription || a.excerpt, type: "article", image: a.image, article: a, ld,
      crumbs: [...(cat ? [{ name: cat.name, path: categoryPath(cat.slug) }] : []), { name: a.title, path }],
      body: `<div class="w ar"><article><header class="ah"><h1>${esc(a.title)}</h1><p class="ex">${esc(a.excerpt)}</p><div class="me">${esc(ui.by)} ${esc(a.authorName || s.name)} · <time datetime="${(updated ? a.updatedAt : a.publishedAt).toISOString()}">${esc(updated ? ui.updated : ui.published)} ${this.date.format(updated ? a.updatedAt : a.publishedAt)}</time> · ${Math.max(1, Math.round(words / 220))} ${esc(ui.minutes)}</div></header>
${below}${a.image ? `<figure class="fi">${this.img(a.image, "(max-width:760px) 100vw, 720px", true, esc(a.imageAlt))}${credit}</figure>` : ""}
${toc.length > 2 ? `<nav class="toc" aria-label="${esc(ui.toc)}"><strong>${esc(ui.toc)}</strong><ul>${toc.map((t) => `<li><a href="#${t.id}">${esc(t.text)}</a></li>`).join("")}</ul></nav>` : ""}
<div class="ct">${body}</div>
${a.faq.length ? `<section class="fq"><h2>${esc(ui.faq)}</h2>${a.faq.map((f) => `<details><summary>${esc(f.question)}</summary><p>${esc(f.answer)}</p></details>`).join("")}</section>` : ""}
${a.sources.length ? `<section class="so"><h2>${esc(ui.sources)}</h2><ul>${a.sources.map((x) => `<li><a href="${esc(x.url)}" rel="noopener">${esc(x.title)}</a></li>`).join("")}</ul></section>` : ""}
${end}</article>${side ? `<div class="sb">${side}</div>` : ""}</div>
${rel.length ? `<div class="w"><section aria-labelledby="rel"><div class="st"><h2 id="rel">${esc(ui.related)}</h2></div><div class="cards">${rel.map((r) => this.card(r, "h3")).join("")}</div></section></div>` : ""}`,
    });
  }

  private static(p: RPage): RenderedFile {
    const { s, ui, o } = this;
    const path = `/${p.slug}`;
    const privacy = s.pages.find((x) => x.type === "PRIVACY");
    const form = p.type !== "CONTACT" ? "" : o.contactEmail !== undefined ? `<p><a href="mailto:${esc(o.contactEmail)}">${esc(o.contactEmail)}</a></p>` : `<form class="fm" id="fm" method="post" action="${esc(o.apiOrigin)}/api/public/contact/${esc(s.id)}">
<label>${esc(ui.name)}<input name="name" required maxlength="100" autocomplete="name"></label><label>${esc(ui.email)}<input type="email" name="email" required maxlength="200" autocomplete="email"></label>
<label>${esc(ui.message)}<textarea name="message" rows="6" required minlength="10" maxlength="5000"></textarea></label><input class="hp" name="website" tabindex="-1" autocomplete="off" aria-hidden="true">
<label class="ck"><input type="checkbox" name="accept" value="1" required><span>${privacy ? `<a href="${this.u(`/${privacy.slug}`)}">${esc(ui.accept)}</a>` : esc(ui.accept)}</span></label><div><button class="bt">${esc(ui.send)}</button></div><p id="fo" role="status"></p></form>`;
    return this.html(path, {
      path, title: p.metaTitle || p.title, description: p.metaDescription || stripHtml(p.contentHtml).slice(0, 155) || s.description, crumbs: [{ name: p.title, path }],
      body: `<div class="w"><article class="pg"><header class="ah"><h1>${esc(p.title)}</h1></header><div class="ct">${this.content(p.contentHtml)}</div>${form}</article></div>`,
    });
  }

  all(): RenderedFile[] {
    const { s, ui } = this;
    const pages = s.pages.filter((p) => p.type !== "HOME");
    const files: RenderedFile[] = [this.home(), ...this.categories(), ...pages.map((p) => this.static(p)), ...this.articles.map((a) => this.article(a))];
    files.push(this.html("/404", { path: "/404", title: ui.notFound, description: ui.notFoundText, noindex: true, body: `<div class="w"><header class="ah"><h1>${esc(ui.notFound)}</h1><p class="ex">${esc(ui.notFoundText)}</p><p><a href="${this.base}/">${esc(ui.backHome)}</a></p></header>${this.articles.length ? this.cards(this.articles.slice(0, 3), "h2") : ""}</div>` }, 404));
    const lastmod = new Map(this.articles.map((a) => [`/${a.slug}`, a.updatedAt]));
    for (const p of pages) lastmod.set(`/${p.slug}`, p.updatedAt);
    const newest = this.articles.reduce<Date | null>((m, a) => (!m || a.updatedAt > m ? a.updatedAt : m), null);
    if (newest) lastmod.set("/", newest);
    const urls = files.filter((f) => !f.status && !/<meta name="robots" content="noindex/.test(f.body)).map((f) => f.path);
    const text = (path: string, contentType: string, body: string) => files.push({ path, contentType, body });
    text("/sitemap.xml", "application/xml; charset=utf-8", `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map((p) => `<url><loc>${esc(this.abs(p))}</loc>${lastmod.has(p) ? `<lastmod>${lastmod.get(p)!.toISOString()}</lastmod>` : ""}</url>`).join("")}</urlset>`);
    text("/robots.txt", "text/plain; charset=utf-8", s.seo.indexable ? `User-agent: *\nAllow: /\n\nSitemap: ${this.abs("/sitemap.xml")}\n` : "User-agent: *\nDisallow: /\n");
    if (s.publisherId || s.adsTxtExtra.trim()) text("/ads.txt", "text/plain; charset=utf-8", adsTxt(s));
    text("/logo.svg", "image/svg+xml", logoSymbol(s.brand, s.theme, s.name, 512));
    text("/feed.xml", "application/rss+xml; charset=utf-8", `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>${esc(s.name)}</title><link>${esc(this.abs("/"))}</link><description>${esc(s.description)}</description><language>${s.language}</language>${this.articles.slice(0, 20).map((a) => `<item><title>${esc(a.title)}</title><link>${esc(this.abs(`/${a.slug}`))}</link><guid>${esc(this.abs(`/${a.slug}`))}</guid><pubDate>${a.publishedAt.toUTCString()}</pubDate><description>${esc(a.excerpt)}</description></item>`).join("")}</channel></rss>`);
    const taken = new Set(files.map((f) => f.path));
    for (const r of s.redirects) if (!taken.has(r.from)) files.push({ path: r.from, contentType: "text/plain", body: "", status: 301, location: r.to });
    return files;
  }
}

export const usedFonts = (s: SiteData) => [...new Set([s.theme.headingFont, s.theme.bodyFont])].filter((f) => f in FONTS);
