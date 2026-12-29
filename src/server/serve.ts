import "server-only";
import { readAsset } from "./site/assets";
import { readFont } from "./site/publish";

const IMMUTABLE = { "Cache-Control": "public, max-age=31536000, immutable", "Access-Control-Allow-Origin": "*", "X-Content-Type-Options": "nosniff" };

/** Imágenes y fuentes, comunes a las webs publicadas y a la vista previa. */
export async function serveStatic(siteId: string, path: string): Promise<Response | null> {
  const font = /^\/fonts\/([\w-]+)\.woff2$/.exec(path);
  if (font) {
    const d = await readFont(font[1]!);
    return d ? new Response(d, { headers: { ...IMMUTABLE, "Content-Type": "font/woff2" } }) : null;
  }
  const media = /^\/media\/([\w-]+)-(\d+)\.webp$/.exec(path);
  if (media) {
    const d = await readAsset(siteId, media[1]!, +media[2]!);
    return d ? new Response(d, { headers: { ...IMMUTABLE, "Content-Type": "image/webp" } }) : null;
  }
  return null;
}
