import { describe, expect, it } from "vitest";
import { PUBLISHER_ID } from "@/lib/site-config";
import { slugify } from "@/lib/utils";
import { costUsd } from "@/server/ai/usage";
import { decrypt, encrypt, hashPassword, verifyPassword } from "@/server/crypto";
import { previewBase, readPreviewToken } from "@/server/preview";
import { renderSite } from "@/server/render";
import { adsTxt, placeAds } from "@/server/render/ads";
import { normalizeTheme } from "@/server/site/create";
import { legalDocs, PENDING } from "@/server/site/legal";
import { keywordPriority, parseKeywordCsv, parseNumber } from "@/server/site/research";
import { cleanHtml, topLevelBlocks } from "@/server/site/sanitize";
import { covers, qualityBlockers, scoreArticle, similarity } from "@/server/site/seo-score";
import { contrast } from "@/lib/color";
import { article, para, siteData, words } from "./helpers";

const opts = { origin: "https://huerto.test", apiOrigin: "http://localhost:3000" };
const file = (d = siteData(), path = "/regar-verano", o = {}) => renderSite(d, { ...opts, ...o }).find((f) => f.path === path)!;

const { COMMERCIAL_LICENSE } = await import("@/server/integrations/commons");
const { nicheScore, rankNiches, summarizeMetrics } = await import("@/lib/niche-score");
const { bodyImages, imgTag, insertBodyImages } = await import("@/server/site/photos");

describe("limpieza de HTML", () => {
  it("elimina scripts, eventos y esquemas peligrosos", () => {
    const h = cleanHtml(`<h1>T</h1><p onclick="x()">a<script>alert(1)</script></p><a href="javascript:alert(1)">x</a><img src="http://x/i.png"><iframe src="https://x"></iframe>`);
    expect(h).toContain("<h2>T</h2>");
    expect(h).not.toMatch(/script|onclick|javascript|iframe|http:\/\/x/);
  });
  it("retira enlaces inventados y conserva el texto", () => {
    const h = cleanHtml(`<p><a href="/ok">A</a><a href="/no">B</a><a href="https://f.test/1">C</a><a href="https://no.test">D</a></p>`, { internal: new Set(["/ok"]), external: new Set(["https://f.test/1"]) });
    expect(h.match(/<a /g)).toHaveLength(2);
    expect(h).toMatch(/B.*D/);
  });
  it("mantiene imágenes propias y tablas", () => {
    const h = cleanHtml(`<img src="/media/abc-800.webp" alt="x"><table><tr><td colspan="2">1</td></tr></table>`);
    expect(h).toContain("/media/abc-800.webp");
    expect(h).toContain("<td");
  });
  it("separa bloques anidados", () => expect(topLevelBlocks("<p>a</p><ul><li><p>b</p></li></ul><hr><p>c</p>").map((b) => b.tag)).toEqual(["p", "ul", "hr", "p"]));
});

describe("anuncios", () => {
  const AD = "<ad>", BT = "<between>";
  it("no pone anuncios en textos cortos", () => expect(placeAds(para(200), AD, BT, false)).not.toMatch(/ad>|between>/));
  it("respeta la distancia y el máximo", () => {
    const html = Array.from({ length: 12 }, (_, i) => `<h2>S${i}</h2>${para(130, `s${i}`)}${para(130, `t${i}`)}`).join("");
    const parts = placeAds(html, AD, BT, true).split(/<ad>|<between>/);
    expect(parts.length - 1).toBeLessThanOrEqual(4);
    expect(parts.length).toBeGreaterThan(2);
    for (const p of parts.slice(1, -1)) expect(p.replace(/<[^>]+>/g, " ").trim().split(/\s+/).length).toBeGreaterThanOrEqual(250);
  });
  it("nunca pega un anuncio justo después de un encabezado", () => {
    const html = Array.from({ length: 6 }, (_, i) => `<h2>S${i}</h2>${para(200, `s${i}`)}`).join("");
    expect(placeAds(html, AD, BT, false)).not.toMatch(/<\/h2>\s*<(ad|between)>/);
  });
  it("genera ads.txt", () => {
    expect(adsTxt({ publisherId: "pub-1234567890123456", adsTxtExtra: "" })).toBe("google.com, pub-1234567890123456, DIRECT, f08c47fec0942fa0\n");
    expect(adsTxt({ publisherId: null, adsTxtExtra: "" }).trim()).toBe("");
    expect(PUBLISHER_ID.test("ca-pub-123")).toBe(false);
  });
  it("con los anuncios apagados solo queda la verificación", () => {
    const b = file(siteData({ adsEnabled: false })).body;
    expect(b).not.toContain('class="adsbygoogle"');
    expect(b).toContain("ca-pub-1234567890123456");
  });
  it("la vista previa no carga scripts de Google", () => expect(file(siteData(), "/regar-verano", { preview: true, basePath: "/preview/t" }).body.match(/<script[^>]+src=/)).toBeNull());
  it("el banner propio no carga anuncios sin consentimiento", () => {
    const b = file(siteData({ consentMode: "BUILTIN" })).body;
    expect(b).not.toMatch(/<script[^>]+src="https:\/\/pagead2/);
    expect(b).toMatch(/denied/);
  });
});

describe("generador", () => {
  it("incluye el SEO técnico en cada artículo", () => {
    const b = file().body;
    for (const s of ['rel="canonical" href="https://huerto.test/regar-verano"', 'property="og:title"', 'name="twitter:card"', "BreadcrumbList", '"FAQPage"', "<title>"]) expect(b).toContain(s);
    expect(b.match(/<h1/g)).toHaveLength(1);
    for (const m of b.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)) expect(() => JSON.parse(m[1]!)).not.toThrow();
  });
  it("genera sitemap, robots, ads.txt, 404 y redirecciones", () => {
    const files = renderSite(siteData(), opts);
    const by = new Map(files.map((f) => [f.path, f]));
    expect(by.get("/sitemap.xml")!.body).toContain("https://huerto.test/regar-verano");
    expect(by.get("/robots.txt")!.body).toContain("Sitemap: https://huerto.test/sitemap.xml");
    expect(by.get("/ads.txt")).toBeTruthy();
    expect(by.get("/404")!.status).toBe(404);
    expect(by.get("/viejo")).toMatchObject({ status: 301, location: "/regar-verano" });
    expect(new Set(files.map((f) => f.path)).size).toBe(files.length);
  });
  it("escapa los datos del usuario", () => {
    const d = siteData({ name: `<script>alert("x")</script>`, articles: [article({ title: `</title><script>x</script>`, faq: [{ question: "</script><img onerror=1>", answer: "a" }] })] });
    for (const f of renderSite(d, opts).filter((x) => x.contentType.includes("html"))) expect(f.body).not.toMatch(/<script>alert|<script>x<|<img onerror/);
  });
  it("no indexa cuando se pide", () => {
    const d = siteData(); d.seo.indexable = false;
    expect(file(d).body).toMatch(/<meta name="robots" content="noindex/);
  });
  it("todos los enlaces internos existen", () => {
    const files = renderSite(siteData(), opts);
    const paths = new Set(files.map((f) => f.path));
    for (const f of files.filter((x) => x.contentType.includes("html"))) for (const m of f.body.matchAll(/<a [^>]*href="(\/[^"#?]*)/g)) expect(paths, `${f.path} -> ${m[1]}`).toContain(m[1]!);
  });
  it("retira los enlaces a artículos no publicados", () => {
    const b = file(siteData({ articles: [article({ contentHtml: `<p>Ver <a href="/borrador">el borrador</a></p>` })] })).body;
    expect(b).toContain("el borrador");
    expect(b).not.toContain('href="/borrador"');
  });
});

describe("calidad y SEO", () => {
  const a = { ...article(), primaryKeyword: "regar en verano", hasImage: true, imageAlt: "x", categoryId: "c", metaTitle: "Cómo regar en verano sin desperdiciar", metaDescription: "m".repeat(120) };
  it("puntúa entre 0 y 100", () => { const s = scoreArticle(a).score; expect(s).toBeGreaterThan(50); expect(s).toBeLessThanOrEqual(100); expect(scoreArticle({ ...a, contentHtml: "", primaryKeyword: "" }).score).toBeLessThan(scoreArticle(a).score - 20); });
  it("reconoce la clave sin exigir la frase literal", () => { expect(covers("Cómo se riegan tomates: regar bien en pleno verano", "regar en verano")).toBe(true); expect(covers("Otra cosa", "regar en verano")).toBe(false); });
  it("bloquea contenido corto, provisional, duplicado y canibalizado", () => {
    const ids = (x: Partial<typeof a>, o: { id: string; title: string; primaryKeyword: string; contentHtml: string }[] = []) => qualityBlockers({ ...a, ...x }, o).map((b) => b.id);
    expect(ids({})).toEqual([]);
    expect(ids({ contentHtml: para(50) })).toContain("thin");
    expect(ids({ contentHtml: `${para(300)}[PENDIENTE]` })).toContain("placeholder");
    expect(ids({}, [{ id: "b", title: "B", primaryKeyword: "Regar en verano", contentHtml: para(300, "otro") }])).toEqual(["cannibal"]);
    expect(ids({}, [{ id: "b", title: "B", primaryKeyword: "otra", contentHtml: a.contentHtml }])).toEqual(["duplicate"]);
  });
  it("mide la similitud", () => { expect(similarity(para(100), para(100))).toBe(1); expect(similarity(para(100, "a"), para(100, "b"))).toBe(0); });
});

describe("palabras clave", () => {
  it("lee números en formato español e inglés", () => { expect(parseNumber("1.234")).toBe(1234); expect(parseNumber("1,234.56")).toBe(1234.56); expect(parseNumber("0,45")).toBe(0.45); expect(parseNumber("1.234,5")).toBe(1234.5); expect(parseNumber("—")).toBeNull(); });
  it("lee CSV de Keyword Planner y Ahrefs", () => {
    expect(parseKeywordCsv(`Informe\n2026\nKeyword\tAvg. monthly searches\tCompetition (indexed value)\nriego\t1,300\t45`)).toEqual([{ phrase: "riego", volume: 1300, cpc: null, difficulty: null, competition: 0.45, intent: null }]);
    expect(parseKeywordCsv(`"Keyword","Volume","KD","CPC"\n"riego, goteo","500","12","0.80"`)[0]).toMatchObject({ phrase: "riego, goteo", volume: 500, difficulty: 12, cpc: 0.8 });
    expect(parseKeywordCsv("a,b\n1,2")).toEqual([]);
  });
  it("nunca presenta una estimación como dato", () => {
    const k = { volume: null, difficulty: null, cpc: null, aiPotential: 4, intent: "INFORMATIONAL" };
    expect(keywordPriority(k)).toEqual({ value: 80, basis: "estimación" });
    expect(keywordPriority({ ...k, volume: 100 })!.basis).toBe("datos");
    expect(keywordPriority({ ...k, aiPotential: null })).toBeNull();
  });
});

describe("seguridad y utilidades", () => {
  it("cifra con contexto: una credencial no vale en otro espacio", () => { const c = encrypt("secreto", "a:X"); expect(c).not.toContain("secreto"); expect(decrypt(c, "a:X")).toBe("secreto"); expect(() => decrypt(c, "b:X")).toThrow(); });
  it("comprueba contraseñas", async () => { const h = await hashPassword("correcta-1234"); expect(await verifyPassword("correcta-1234", h)).toBe(true); expect(await verifyPassword("otra", h)).toBe(false); });
  it("la vista previa exige una firma válida", () => { const t = previewBase("site1").split("/")[2]!; expect(readPreviewToken(t)).toBe("site1"); expect(readPreviewToken(t.replace("site1", "site2"))).toBeNull(); });
  it("crea direcciones limpias", () => { expect(slugify("  ¿Qué es el Ñandú? 100%  ")).toBe("que-es-el-nandu-100"); expect(slugify(words(60)).length).toBeLessThanOrEqual(75); });
  it("corrige paletas ilegibles", () => { const t = normalizeTheme({ ...siteData().theme, background: "#000000", text: "#eeeeee", primary: "#ffffee" }); expect(contrast(t.text, t.background)).toBeGreaterThan(7); expect(contrast(t.primary, t.background)).toBeGreaterThanOrEqual(3); });
  it("marca los datos legales que faltan", () => { const i = { siteName: "X", legal: { ownerName: "", taxId: "", address: "", email: "" }, ads: true, analytics: true, googleCmp: true }; expect(legalDocs("es", i).LEGAL.html).toContain(PENDING); expect(legalDocs("es", { ...i, legal: { ownerName: "Ana", taxId: "1", address: "C/ 1", email: "a@b.es" } }).LEGAL.html).not.toContain(PENDING); });
  it("calcula el coste", () => expect(costUsd("claude-opus-5-6", { input: 1e6, output: 1e6, cacheRead: 0, cacheWrite: 0, webSearches: 100 })).toBeCloseTo(25));
});

describe("puntuación de nichos", () => {
  const n = (v: number, keywords = ["a"]) => ({ demand: v, ease: v, ads: v, breadth: v, safety: v, keywords });
  const row = (phrase: string, volume: number | null, difficulty = 20) => ({ phrase, volume, cpc: 1, difficulty });
  it("va de 0 a 100 y ordena de mejor a peor", () => {
    expect(nicheScore(n(1))).toBe(0); expect(nicheScore(n(5))).toBe(100);
    expect(rankNiches([n(2), n(4)], []).list.map((x) => x.score)).toEqual([75, 25]);
  });
  it("solo puntúa con datos si los hay de todos", () => {
    const some = rankNiches([n(3, ["a"]), n(3, ["b"])], [row("a", 5000), row("b", null)]);
    expect(some.withData).toBe(false); expect(some.list.every((x) => x.score === 50)).toBe(true);
    const all = rankNiches([n(3, ["a"]), n(3, ["B"])], [row("a", 100), row("b", 90000)]);
    expect(all.withData).toBe(true); expect(all.list[0]!.niche.keywords).toEqual(["B"]);
  });
  it("suma volúmenes y usa la mediana del CPC", () => expect(summarizeMetrics(["a", "b", "c"], [row("a", 10), { ...row("b", 30), cpc: 9 }, { ...row("c", null), cpc: null }])).toEqual({ volume: 40, keywords: 2, cpc: 5, difficulty: 20 }));
});

describe("fotos en el texto", () => {
  it("las coloca en su sección y las conserva al reescribir", () => {
    const html = insertBodyImages("<p>i</p><h2>Uno</h2><p>a</p><h2>Dos</h2><p>b</p>", [{ heading: "dos", img: imgTag("/media/x-800.webp", 'Una "maceta"') }]);
    expect(html.replaceAll("\n", "")).toBe('<p>i</p><h2>Uno</h2><p>a</p><h2>Dos</h2><p>b</p><img src="/media/x-800.webp" alt="Una &quot;maceta&quot;">');
    const moved = insertBodyImages("<h2>Dos</h2><p>nuevo</p><h2>Tres</h2><p>c</p>", bodyImages(html));
    expect(moved.replaceAll("\n", "")).toMatch(/^<h2>Dos<\/h2><p>nuevo<\/p><img [^>]+><h2>Tres/);
  });
  it("no toca el texto si no hay imágenes", () => expect(insertBodyImages("<p>a</p><p>b</p>", [])).toBe("<p>a</p><p>b</p>"));
});

it("solo acepta licencias que permiten uso comercial y adaptación", () => {
  for (const ok of ["CC0", "CC BY 2.0", "CC BY-SA 4.0", "CC BY-SA 3.0 de", "CC BY-SA 4.0-3.0-2.5", "Public domain"]) expect(COMMERCIAL_LICENSE.test(ok), ok).toBe(true);
  for (const no of ["CC BY-NC 4.0", "CC BY-NC-SA 3.0", "CC BY-ND 4.0", "CC BY-NC", "Fair use", ""]) expect(COMMERCIAL_LICENSE.test(no), no).toBe(false);
});
