import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { buildWeb, SLUG, WebError, writeWeb } from "./generar";

const root = path.resolve(import.meta.dirname, "../..");
const args = process.argv.slice(2);
const name = args.find((a) => !a.startsWith("--")) ?? "";
const publish = args.includes("--publicar"), serve = args.includes("--ver");
const TYPES: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".svg": "image/svg+xml", ".webp": "image/webp", ".woff2": "font/woff2", ".xml": "application/xml", ".txt": "text/plain; charset=utf-8", ".json": "application/json" };

/** Sirve la carpeta como lo hace Cloudflare Pages: sin .html y con 404.html. */
function preview(out: string) {
  const port = Number(process.env.PORT ?? 4321);
  createServer(async (req, res) => {
    const p = path.posix.normalize(decodeURIComponent(new URL(req.url ?? "/", "http://x").pathname));
    for (const rel of p === "/" ? ["index.html"] : [p, `${p}.html`]) {
      const body = await readFile(path.join(out, rel)).catch(() => null);
      if (body) { res.writeHead(200, { "content-type": TYPES[path.extname(rel)] ?? "application/octet-stream" }); return res.end(body); }
    }
    res.writeHead(404, { "content-type": TYPES[".html"] });
    res.end(await readFile(path.join(out, "404.html")));
  }).listen(port, "127.0.0.1", () => console.log(`Vista previa: http://localhost:${port}`));
}

if (!SLUG.test(name)) {
  console.error("Uso: npm run web -- <carpeta de webs/> [--ver] [--publicar]");
  process.exit(2);
}
try {
  const o = { publish };
  const b = await buildWeb(path.join(root, "webs", name), o);
  for (const s of b.scores) console.log(`${String(s.score).padStart(3)}/100  ${s.slug}`);
  if (b.skipped.length) console.log(`\nSin publicar: ${b.skipped.join(", ")}`);
  if (b.advice.length) console.log(`\nConviene mejorar:\n${b.advice.map((p) => `- ${p.where}: ${p.message}`).join("\n")}`);
  if (b.blockers.length) console.log(`\n${publish ? "No se puede publicar" : "Falta antes de publicar"}:\n${b.blockers.map((p) => `- ${p.where}: ${p.message}`).join("\n")}`);
  if (publish && b.blockers.length) process.exit(1);
  const out = await writeWeb(root, name, b, o);
  console.log(`\n${publish ? "Lista para subir" : "Borrador"}: ${path.relative(root, out)} (${b.files.length} archivos)`);
  if (serve) preview(out);
} catch (e) {
  if (!(e instanceof WebError)) throw e;
  console.error(e.message);
  process.exit(1);
}
