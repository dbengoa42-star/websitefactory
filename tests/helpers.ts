import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { brandSchema, footerSchema, legalSchema, seoSchema, themeSchema } from "@/lib/site-config";
import type { RArticle, SiteData } from "@/server/render";

/** Texto con palabras variadas, para que dos artículos distintos no se consideren duplicados. */
export const words = (n: number, seed = "x") => Array.from({ length: n }, (_, i) => `${seed}${(i * 7919) % 997}w${i}`).join(" ");
export const para = (n: number, seed?: string) => `<p>${words(n, seed)}</p>`;

export const article = (o: Partial<RArticle> = {}): RArticle => ({
  id: "a1", title: "Cómo regar en verano", slug: "regar-verano", excerpt: "Entradilla", contentHtml: `<h2>Uno</h2>${para(200)}<h2>Dos</h2>${para(200, "y")}<h2>Tres</h2>${para(200, "z")}<h2>Cuatro</h2>${para(200, "q")}`,
  metaTitle: "", metaDescription: "Meta", faq: [{ question: "¿Cuándo?", answer: "Al amanecer." }], sources: [{ title: "Fuente", url: "https://example.org/a" }], categorySlug: "riego", image: null, imageAlt: "", authorName: "", publishedAt: new Date("2026-05-01T08:00:00Z"), updatedAt: new Date("2026-05-02T08:00:00Z"), keywords: [], ...o,
});
export const siteData = (o: Partial<SiteData> = {}): SiteData => ({
  id: "s1", name: "Huerto & Balcón", tagline: "Cultivar en poco espacio", description: "Descripción", language: "es", country: "ES", theme: themeSchema.parse({}), brand: brandSchema.parse({}), nav: [{ label: "Inicio", href: "/" }], footer: footerSchema.parse({}), seo: seoSchema.parse({}), legal: legalSchema.parse({}),
  categories: [{ name: "Riego", slug: "riego", description: "Todo sobre el riego" }],
  pages: ([["HOME", ""], ["ABOUT", "sobre-nosotros"], ["CONTACT", "contacto"], ["PRIVACY", "politica-de-privacidad"], ["COOKIES", "politica-de-cookies"], ["LEGAL", "aviso-legal"]] as const).map(([type, slug]) => ({ type, slug, title: type, contentHtml: "<p>Texto</p>", metaTitle: "", metaDescription: "", updatedAt: new Date("2026-05-01") })),
  articles: [article()], images: new Map(), slots: (["BELOW_TITLE", "IN_CONTENT", "BETWEEN_SECTIONS", "SIDEBAR", "END"] as const).map((placement) => ({ placement, slotId: "1234567890", enabled: true, device: "ALL" as const })), redirects: [{ from: "/viejo", to: "/regar-verano" }],
  publisherId: "pub-1234567890123456", adsEnabled: true, autoAds: false, consentMode: "GOOGLE_CMP", adsTxtExtra: "", gaMeasurementId: null, ...o,
});

/**
 * DOBLE DE PRUEBAS de la API de Anthropic. Habla el mismo protocolo (SSE), pero no
 * es un modelo: devuelve datos fijos para comprobar nuestro código sin gastar saldo.
 */
export async function fakeAnthropic(port = 0) {
  const calls: { kind: string; body: Record<string, unknown> }[] = [];
  const state = { fail: 0, status: 529, malformed: 0, stop: "" };
  let n = 0;
  const reply = (body: Record<string, any>): { kind: string; json: unknown } => {
    const props = Object.keys(body.output_config?.format?.schema?.properties ?? {});
    const prompt = String(body.messages[0].content);
    if (props.includes("subniches")) return { kind: "report", json: { summary: "Resumen", audience: "Personas con balcón", monetization: { assessment: "Encaja", adFit: "media", policyRisks: [], seasonality: "Primavera" }, subniches: [{ name: "Aromáticas", description: "d", opportunity: "alta", reason: "r" }], competitors: [{ name: "Real", url: "https://example.org/fuente", note: "n" }, { name: "Inventada", url: "https://inventada.example/x", note: "n" }], contentGaps: ["hueco"], clusters: [{ name: "Riego", keywords: Array.from({ length: 14 }, (_, i) => ({ phrase: `riego tema ${i}`, intent: "INFORMATIONAL", potential: 3 })), articleIdeas: [] }] } };
    if (props.includes("niches")) {
      const niche = (name: string, n: number) => ({ name, description: "Guías prácticas para quien empieza.", audience: "Personas que viven en la ciudad", demand: n, demandReason: "Hay foros activos con preguntas repetidas.", ease: 9 - n, easeReason: "Conviven medios grandes y webs pequeñas.", ads: 4, adsReason: "Hay tiendas y marcas que se anuncian.", breadth: 4, breadthReason: "Admite muchas dudas concretas.", safety: 5, safetyReason: "No toca temas sensibles.", seasonality: "Más interés en primavera", keywords: Array.from({ length: 6 }, (_, i) => `${name.toLowerCase()} duda ${i}`), firstArticles: ["Por dónde empezar", "Errores habituales", "Qué comprar primero"], competitors: [{ name: "Real", url: "https://example.org/fuente" }, { name: "Inventada", url: "https://inventada.example/x" }] });
      return { kind: "niches", json: { overview: "El primero tiene más recorrido; el segundo es más fácil, con menos interés.", niches: [niche("Furgonetas camper de alquiler", 3), niche("Huertos en balcones pequeños", 5), niche("Huertos en balcones pequeños", 1)] } };
    }
    if (props.includes("logo")) return { kind: "blueprint", json: { name: "Balcón Verde", tagline: "Cultiva en poco espacio", description: "Guías claras para cultivar hortalizas y aromáticas en balcones y terrazas pequeñas durante todo el año.", theme: { primary: "#fafafa", accent: "#c8553d", background: "#101010", surface: "#f5f1e9", text: "#cccccc", headingFont: "lora", bodyFont: "inter", radius: 99, layout: "magazine" }, logo: { shape: "hoja", monogram: "BVX" }, categories: [{ name: "Riego", description: "Agua" }, { name: "Plagas", description: "Bichos" }] } };
    if (props.includes("homeHtml")) return { kind: "pages", json: { homeHtml: "<p>Bienvenida</p>", aboutHtml: `<h2>Quiénes somos</h2>${para(120)}<script>alert(1)</script>`, contactHtml: "<p>Escríbenos</p>" } };
    if (props.includes("articles")) return { kind: "plan", json: { articles: Array.from({ length: 12 }, (_, i) => ({ title: `Guía de riego número ${i}`, primaryKeyword: `riego tema ${i}`, secondaryKeywords: ["agua"], intent: "INFORMATIONAL", category: i % 2 ? "Plagas" : "Riego", brief: "b" })) } };
    if (props.includes("contentHtml")) {
      const k = ++n;
      return { kind: "article", json: { title: `Riego tema ${k} explicado`, metaTitle: `Riego tema ${k}: guía práctica completa`, metaDescription: "Aprende a regar macetas en verano sin desperdiciar agua, con frecuencias orientativas y señales claras de falta o exceso.", excerpt: "Entradilla", contentHtml: `<h2>Riego tema</h2>${para(150, `a${k}`)}<h2>Dos</h2>${para(150, `b${k}`)}<p><a href="/c/riego">Más</a> <a href="/no-existe">Roto</a> <a href="https://example.org/fuente">Fuente</a> <a href="https://inventada.example/x">Falsa</a></p><h2>Tres</h2>${para(150, `c${k}`)}<script>alert(1)</script>`, faq: [{ question: "¿Sí?", answer: "Sí." }], sourceUrls: ["https://example.org/fuente", "https://inventada.example/x"], imageQuery: "watering plants", imageAlt: "Regadera", bodyImages: [{ heading: "Dos", query: "tomato pot", description: "Tomatera en maceta" }, { heading: "No existe", query: "drip irrigation", description: "Riego por goteo" }] } };
    }
    if (props.includes("issues")) return { kind: "review", json: { issues: [{ severity: "media", quote: "q", problem: "p", suggestion: "s" }] } };
    throw new Error(`Petición inesperada: ${props.join()} ${prompt.slice(0, 80)}`);
  };
  const server = createServer(async (req, res) => {
    let raw = "";
    for await (const c of req) raw += c;
    const body = raw ? JSON.parse(raw) : {};
    if (state.fail > 0) { state.fail--; res.writeHead(state.status, { "content-type": "application/json", "x-should-retry": "false" }); return res.end(JSON.stringify({ type: "error", error: { type: "error", message: "fallo de prueba" } })); }
    if (req.method === "GET") { res.writeHead(200, { "content-type": "application/json" }); return res.end(JSON.stringify({ data: [], has_more: false, first_id: null, last_id: null })); }
    const search = Array.isArray(body.tools);
    const r = search ? { kind: "search", json: null } : reply(body);
    calls.push({ kind: r.kind, body });
    let text = search ? "Notas de la investigación" : JSON.stringify(r.json);
    if (!search && state.malformed > 0) { state.malformed--; text = "{no es json"; }
    res.writeHead(200, { "content-type": "text/event-stream" });
    const send = (type: string, d: object) => res.write(`event: ${type}\ndata: ${JSON.stringify({ type, ...d })}\n\n`);
    send("message_start", { message: { id: "msg_test", type: "message", role: "assistant", model: body.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 1000, output_tokens: 1, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 } } });
    let i = 0;
    if (search) {
      send("content_block_start", { index: i, content_block: { type: "web_search_tool_result", tool_use_id: "srvtoolu_1", content: [{ type: "web_search_result", url: "https://example.org/fuente", title: "Fuente real", encrypted_content: "x", page_age: null }] } });
      send("content_block_stop", { index: i++ });
    }
    send("content_block_start", { index: i, content_block: { type: "text", text: "" } });
    send("content_block_delta", { index: i, delta: { type: "text_delta", text } });
    send("content_block_stop", { index: i });
    send("message_delta", { delta: { stop_reason: state.stop || "end_turn", stop_sequence: null }, usage: { output_tokens: 2000, server_tool_use: { web_search_requests: search ? 1 : 0 } } });
    send("message_stop", {});
    res.end();
  });
  await new Promise<void>((r) => server.listen(port, "127.0.0.1", r));
  return { url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, calls, state, close: () => new Promise((r) => server.close(r)) };
}
