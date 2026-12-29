import { cp, mkdtemp, readdir, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { buildWeb, WebError, writeWeb } from "@/estatico/generar";
import { para } from "./helpers";

let root: string, dir: string;
const now = new Date("2026-06-01T00:00:00Z");
const art = (meta: object, html = `<h2>Uno</h2>${para(300, "k")}`) => `<!--${JSON.stringify({ titulo: "Título", entradilla: "E", metaDescripcion: "M", clave: "clave", publicado: "2026-05-01", fuentes: [{ title: "F", url: "https://example.org/a" }], borrador: false, ...meta })}-->\n${html}`;
const put = (rel: string, body: string | Buffer) => writeFile(path.join(dir, rel), body);
const web = async (o: object) => put("web.json", JSON.stringify({ ...JSON.parse(await readFile(path.join(dir, "web.json"), "utf8")), ...o }));
const titular = { ownerName: "Titular de Prueba", taxId: "00000000T", address: "Calle 1", email: "hola@example.org" };

beforeEach(async () => {
  root = await mkdtemp(path.join(tmpdir(), "awf-"));
  dir = path.join(root, "webs/mi-web");
  await cp(path.resolve("webs/ejemplo"), dir, { recursive: true });
  await cp(path.resolve("public/site-fonts"), path.join(root, "public/site-fonts"), { recursive: true });
});
afterEach(() => rm(root, { recursive: true, force: true }));

async function ready() {
  await web({ titular, textosLegalesRevisados: true });
  await cp(path.join(dir, "articulos"), path.join(dir, "paginas"), { recursive: true });
  await rm(path.join(dir, "paginas/calcular-descuento.html"));
  await put("paginas/sobre-nosotros.html", `<!--{"tipo":"ABOUT","titulo":"Sobre nosotros","actualizado":"2026-05-01"}-->${para(100)}`);
  await put("articulos/calcular-descuento.html", art({}));
}

describe("webs estáticas", () => {
  it("genera un borrador completo que no se indexa y avisa de lo que falta", async () => {
    const b = await buildWeb(dir, { publish: false, now });
    const out = await writeWeb(root, "mi-web", b, { publish: false });
    expect(await readdir(out)).toEqual(expect.arrayContaining(["index.html", "404.html", "calcular-descuento.html", "contacto.html", "descuento.js", "fonts", "robots.txt", "sitemap.xml", "_headers"]));
    const html = await readFile(path.join(out, "calcular-descuento.html"), "utf8");
    expect(html).toContain('content="noindex,follow"');
    expect(html).toContain('<script src="/descuento.js" defer>');
    expect(await readFile(path.join(out, "robots.txt"), "utf8")).toContain("Disallow: /");
    expect(b.blockers.map((x) => x.message).join()).toMatch(/titular/);
  });

  it("no publica nada si faltan datos, y conserva la versión anterior", async () => {
    await ready();
    const ok = await buildWeb(dir, { publish: true, now });
    expect(ok.blockers).toEqual([]);
    const out = await writeWeb(root, "mi-web", ok, { publish: true });
    await web({ titular: {} });
    await expect(writeWeb(root, "mi-web", await buildWeb(dir, { publish: true, now }), { publish: true })).rejects.toThrow(WebError);
    expect(await readFile(path.join(out, "aviso-legal.html"), "utf8")).toContain("Titular de Prueba");
  });

  it("publica indexable, con correo en vez de formulario y sin borradores ni artículos futuros", async () => {
    await ready();
    await put("articulos/oculto.html", art({ borrador: true, clave: "b" }));
    await put("articulos/futuro.html", art({ publicado: "2027-01-01", clave: "c" }));
    const b = await buildWeb(dir, { publish: true, now });
    const get = (p: string) => b.files.find((f) => f.path === p)?.body ?? "";
    expect(get("/calcular-descuento")).toContain("index,follow,max-image-preview");
    expect(get("/oculto") + get("/futuro")).toBe("");
    expect(b.skipped).toHaveLength(2);
    expect(get("/contacto")).toContain("mailto:hola@example.org");
    expect(get("/contacto")).not.toContain("<form");
    expect(get("/politica-de-privacidad")).not.toContain("Formulario de contacto");
    expect(get("/sitemap.xml")).toContain("https://web-de-ejemplo.pages.dev/calcular-descuento");
  });

  it("solo carga anuncios cuando se activan; antes deja la verificación y ads.txt", async () => {
    await ready();
    const page = async (activos: boolean) => { await web({ anuncios: { editor: "pub-1234567890123456", activos } }); const b = await buildWeb(dir, { publish: true, now }); return { html: b.files.find((f) => f.path === "/calcular-descuento")!.body, ads: b.files.find((f) => f.path === "/ads.txt")!.body }; };
    const off = await page(false);
    expect(off.html).toContain('name="google-adsense-account"');
    expect(off.html).not.toContain("<script async");
    expect(off.ads).toContain("pub-1234567890123456");
    expect((await page(true)).html).toContain(`<script async src="https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=ca-pub-1234567890123456"`);
  });

  it("detecta enlaces rotos, falta de fuentes y archivos que tapan páginas", async () => {
    await ready();
    await put("articulos/calcular-descuento.html", art({ fuentes: [] }, `${para(300)}<p><a href="/nada">x</a></p>`));
    await put("estatico/contacto.html", "x");
    const m = (await buildWeb(dir, { publish: true, now })).blockers.map((b) => b.message).join("\n");
    expect(m).toMatch(/Enlace roto: \/nada/);
    expect(m).toMatch(/ninguna fuente/);
    expect(m).toMatch(/Taparía/);
  });

  it("prepara las fotos en varios tamaños con su autor", async () => {
    await ready();
    const { mkdir } = await import("node:fs/promises");
    await mkdir(path.join(dir, "imagenes"));
    await put("imagenes/foto.jpg", await sharp({ create: { width: 1000, height: 600, channels: 3, background: "#789" } }).jpeg().toBuffer());
    await web({ imagenes: { foto: { archivo: "foto.jpg", alt: "Una foto", autor: "Autora", licencia: "CC BY 4.0", origen: "https://example.org/f" } } });
    await put("articulos/calcular-descuento.html", art({ imagen: "foto" }));
    const b = await buildWeb(dir, { publish: true, now });
    const out = await writeWeb(root, "mi-web", b, { publish: true });
    expect((await readdir(path.join(out, "media"))).sort()).toEqual(["foto-480.webp", "foto-800.webp"]);
    expect(await readFile(path.join(out, "calcular-descuento.html"), "utf8")).toMatch(/alt="Una foto"[\s\S]*Autora<\/a> \(CC BY 4.0\)/);
  });

  it("explica en qué archivo está el error", async () => {
    await put("articulos/calcular-descuento.html", art({ publicado: "ayer" }));
    await expect(buildWeb(dir, { publish: false })).rejects.toThrow(/articulos\/calcular-descuento\.html · publicado: Usa AAAA-MM-DD/);
  });
});
