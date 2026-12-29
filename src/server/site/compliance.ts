import "server-only";
import { faqSchema, legalSchema, PUBLISHER_ID, readJson, seoSchema, sourcesSchema } from "@/lib/site-config";
import { countWords } from "@/lib/utils";
import { db } from "../db";
import { PENDING } from "./legal";
import { scoreArticle, scoreSite, type Score } from "./seo-score";

export type ComplianceCheck = { id: string; group: "Contenido" | "Legal" | "AdSense" | "Técnico"; label: string; ok: boolean; blocking: boolean; hint: string; tab: string };

export async function siteHealth(siteId: string) {
  const s = await db.site.findUniqueOrThrow({
    where: { id: siteId },
    include: { categories: true, pages: true, domains: true, adSlots: true, articles: { where: { status: { not: "ARCHIVED" } }, include: { featuredAsset: { select: { id: true } } } } },
  });
  const legal = readJson(legalSchema, s.legal, {});
  const seo = readJson(seoSchema, s.seo, {});
  const ready = s.articles.filter((a) => ["APPROVED", "SCHEDULED", "PUBLISHED"].includes(a.status));
  const articleScores = new Map<string, Score>();
  for (const a of s.articles) if (a.contentHtml) articleScores.set(a.id, scoreArticle({ ...a, faq: readJson(faqSchema, a.faq, []), sources: readJson(sourcesSchema, a.sources, []), hasImage: !!a.featuredAsset, imageAlt: a.featuredAlt }));

  const known = new Set(["/", ...s.pages.map((p) => `/${p.slug}`), ...s.articles.map((a) => `/${a.slug}`), ...s.categories.map((c) => `/c/${c.slug}`)]);
  const linked = new Set<string>();
  let broken = 0;
  for (const a of ready) for (const m of a.contentHtml.matchAll(/<a [^>]*href="(\/(?!\/)[^"#?]*)/g)) {
    if (known.has(m[1]!)) { if (m[1] !== `/${a.slug}`) linked.add(m[1]!); } else broken++;
  }
  const page = (t: string) => s.pages.find((p) => p.type === t);
  const about = page("ABOUT"), legalPages = ["PRIVACY", "COOKIES", "LEGAL"].map(page);
  const legalOk = legalPages.every((p) => p && countWords(p.contentHtml) > 60);
  const pending = legalPages.some((p) => p?.contentHtml.includes(PENDING));
  const domain = s.domains.find((d) => d.isPrimary && d.status === "VERIFIED");

  const score = scoreSite({
    articleScores: ready.map((a) => articleScores.get(a.id)?.score ?? 0), description: s.description, hasPages: legalOk && !pending && countWords(about?.contentHtml ?? "") > 80, hasContact: !!page("CONTACT"),
    categoriesWithArticles: s.categories.filter((c) => ready.some((a) => a.categoryId === c.id)).length, hasDomain: !!domain, searchConsole: !!s.gscProperty, indexable: seo.indexable, brokenLinks: broken, orphanArticles: ready.length > 1 ? ready.filter((a) => !linked.has(`/${a.slug}`)).length : 0,
  });

  const c = (group: ComplianceCheck["group"], id: string, label: string, ok: boolean, blocking: boolean, hint: string, tab: string): ComplianceCheck => ({ group, id, label, ok, blocking, hint, tab });
  const checks: ComplianceCheck[] = [
    c("Legal", "owner", "Datos del titular completos", !!(legal.ownerName && legal.email && legal.address), true, "Nombre, dirección y correo del responsable de la web.", "compliance"),
    c("Legal", "pending", "Textos legales sin campos pendientes", legalOk && !pending, true, "Completa los datos del titular y regenera los textos, o edítalos a mano.", "compliance"),
    c("Legal", "reviewed", "Textos legales revisados por ti", !!s.legalReviewedAt, true, "Son un punto de partida. Revísalos para tu jurisdicción y confírmalo.", "compliance"),
    c("Contenido", "articles", "Hay artículos aprobados", ready.length > 0, true, "Aprueba al menos un artículo.", "articles"),
    c("Contenido", "about", "La página «Sobre nosotros» explica quién hace la web", countWords(about?.contentHtml ?? "") > 80, false, "Explica quién está detrás y cómo se elaboran los contenidos.", "pages"),
    c("Contenido", "depth", "Al menos 15 artículos listos", ready.length >= 15, false, `Hay ${ready.length}. Google no publica un mínimo; es una recomendación nuestra para que la web tenga entidad antes de pedir la revisión.`, "articles"),
    c("Contenido", "sources", "Los artículos citan fuentes", ready.length > 0 && ready.every((a) => readJson(sourcesSchema, a.sources, []).length > 0 || /href="https?:/.test(a.contentHtml)), false, "Añade las fuentes de los datos importantes.", "articles"),
    c("Contenido", "alts", "Imágenes con texto alternativo", ready.every((a) => !a.featuredAssetId || !!a.featuredAlt), false, "Completa el texto alternativo de las imágenes destacadas.", "articles"),
    c("Técnico", "domain", "Dominio propio verificado", !!domain, false, "AdSense pide un dominio que controles.", "publish"),
    c("Técnico", "links", "Sin enlaces internos rotos", broken === 0, false, `Enlaces rotos: ${broken}.`, "articles"),
    c("Técnico", "index", "La web permite la indexación", seo.indexable, false, "Actívala en SEO.", "seo"),
    c("AdSense", "publisher", "Publisher ID configurado", !!s.publisherId && PUBLISHER_ID.test(s.publisherId), false, "Se añade a la web el código de verificación y el archivo ads.txt.", "adsense"),
    c("AdSense", "cmp", "Consentimiento con una CMP certificada", s.consentMode === "GOOGLE_CMP", false, "Google exige una CMP certificada para mostrar anuncios personalizados en el EEE, Reino Unido y Suiza. Activa el mensaje en AdSense, en Privacidad y mensajes.", "adsense"),
    c("AdSense", "status", "AdSense marca la web como lista", s.adsenseStatus === "READY", false, "Solo Google decide la aprobación. El estado se actualiza al conectar tu cuenta.", "adsense"),
  ];
  return { score, checks, blockers: checks.filter((x) => x.blocking && !x.ok), articleScores };
}
