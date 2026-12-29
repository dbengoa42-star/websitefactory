/** Doble de Wikimedia Commons, Pexels y Gemini. Solo se usa en las pruebas: ninguna petición sale a esos servicios. */
import sharp from "sharp";

export const photoState = { calls: [], commons: true, geminiFinish: "" };
const HOSTS = ["commons.wikimedia.org", "upload.wikimedia.org", "api.pexels.com", "images.pexels.com", "generativelanguage.googleapis.com"];
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
const COLORS = ["#7c9a5e", "#c98b4b", "#5b86a5", "#a8604f"];
const jpeg = (seed) => {
  const c = COLORS[[...seed].reduce((n, x) => n + x.charCodeAt(0), 0) % COLORS.length];
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="800"><rect width="1400" height="800" fill="${c}"/><circle cx="700" cy="420" r="230" fill="#fff" opacity=".35"/><text x="60" y="740" font-size="48" fill="#fff">Imagen de prueba</text></svg>`;
  return sharp(Buffer.from(svg)).jpeg().toBuffer();
};

export function withFakePhotos(real) {
  return async (input, init) => {
    const u = new URL(typeof input === "string" || input instanceof URL ? input : input.url);
    if (!HOSTS.includes(u.hostname)) return real(input, init);
    const headers = new Headers(init?.headers);
    photoState.calls.push({ url: u.href, headers: Object.fromEntries(headers), body: init?.body ? JSON.parse(init.body) : null });
    if (u.hostname === "commons.wikimedia.org") {
      const q = u.searchParams.get("gsrsearch").split(" filetype")[0];
      const page = (i, license) => [i, { index: i, title: `File:${q} ${i}.jpg`, imageinfo: [{ thumburl: `https://upload.wikimedia.org/t/${encodeURIComponent(q)}-${i}.jpg`, descriptionurl: `https://commons.wikimedia.org/wiki/File:${encodeURIComponent(q)}-${i}.jpg`, width: 2000, height: 1200, mime: "image/jpeg", extmetadata: { LicenseShortName: { value: license }, Artist: { value: "<b>Autora Commons</b>" } } }] }];
      return json({ query: { pages: photoState.commons ? Object.fromEntries([page(1, "CC BY-NC 4.0"), ...[2, 3, 4, 5, 6].map((i) => page(i, "CC BY-SA 4.0"))]) : {} } });
    }
    if (u.hostname === "api.pexels.com") {
      if (headers.get("authorization") !== "clave-pexels-de-prueba-000") return json({ error: "Unauthorized" }, 401);
      const q = u.searchParams.get("query");
      return json({ photos: [1, 2, 3, 4].map((i) => ({ id: i, width: 4000, height: 2600, url: `https://www.pexels.com/photo/${encodeURIComponent(q)}-${i}/`, photographer: "Fotógrafa Pexels", alt: `${q} ${i}`, src: { large: `https://images.pexels.com/${i}-l.jpg`, large2x: `https://images.pexels.com/${i}-2x.jpg` } })) });
    }
    if (u.hostname === "generativelanguage.googleapis.com") {
      if (headers.get("x-goog-api-key") !== "clave-gemini-de-prueba-000") return json({ error: { message: "API key not valid", status: "INVALID_ARGUMENT" } }, 400);
      if (!init?.body) return json({ name: "models/x" });
      const usageMetadata = { promptTokenCount: 100, candidatesTokenCount: photoState.geminiFinish ? 0 : 1120 };
      if (photoState.geminiFinish) return json({ candidates: [{ finishReason: photoState.geminiFinish }], usageMetadata });
      return json({ candidates: [{ finishReason: "STOP", content: { parts: [{ thought: true, inlineData: { mimeType: "image/png", data: "AAAA" } }, { inlineData: { mimeType: "image/jpeg", data: (await jpeg("ia")).toString("base64") } }] } }], usageMetadata });
    }
    return new Response(await jpeg(u.pathname), { headers: { "content-type": "image/jpeg" } });
  };
}
