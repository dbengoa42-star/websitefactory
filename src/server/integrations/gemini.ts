import "server-only";
import { IMAGE_MODEL } from "../ai/pricing";
import { assertBudget, recordUsage } from "../ai/usage";
import { PermanentError, UserError } from "../errors";
import { getCredentials } from "./credentials";

const API = "https://generativelanguage.googleapis.com/v1beta/models";
type Part = { text?: string; thought?: boolean; inlineData?: { mimeType?: string; data?: string } };
type Resp = {
  candidates?: { finishReason?: string; content?: { parts?: Part[] } }[]; promptFeedback?: { blockReason?: string };
  usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number; thoughtsTokenCount?: number }; error?: { message?: string; status?: string };
};

async function call(apiKey: string, path: string, body?: unknown) {
  const r = await fetch(API + path, { method: body ? "POST" : "GET", headers: { "x-goog-api-key": apiKey, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(120_000) }).catch(() => null);
  if (!r) throw new UserError("Gemini no responde ahora mismo.");
  const j = (await r.json().catch(() => ({}))) as Resp;
  if (r.ok) return j;
  if (r.status === 401 || r.status === 403 || /api key/i.test(j.error?.message ?? "")) throw new PermanentError("Gemini no acepta la clave.");
  if (r.status === 404) throw new PermanentError(`El modelo de imágenes ${IMAGE_MODEL} no está disponible para esta clave.`);
  if (r.status === 429) throw new UserError("Gemini ha rechazado la petición por límite de uso. Comprueba que la clave tiene la facturación activa.");
  throw new UserError(`Gemini respondió con un error ${r.status}.`);
}

/** Comprueba la clave y el acceso al modelo sin generar nada, así que no cuesta dinero. */
export const verifyGemini = (apiKey: string) => call(apiKey, `/${IMAGE_MODEL}`);

const photoPrompt = (subject: string, context: string) => `Fotografía realista para ilustrar un artículo${context ? ` sobre «${context}»` : ""}.

Escena: ${subject}

Luz natural, composición sencilla con un motivo claro, encuadre horizontal. Sin texto, letras, logotipos, marcas ni marcas de agua. Sin personas reconocibles ni famosos: si aparece alguien, solo manos o de espaldas. No representes un suceso real ni un producto de una marca concreta.`;

/** Genera una foto con el presupuesto de IA del espacio de trabajo. */
export async function generatePhoto(meta: { workspaceId: string; siteId: string }, subject: string, context = ""): Promise<Buffer> {
  const c = await getCredentials(meta.workspaceId, "GEMINI");
  if (!c) throw new UserError("Conecta Gemini en Integraciones para generar fotografías.");
  await assertBudget(meta.workspaceId);
  const j = await call(c.apiKey, `/${IMAGE_MODEL}:generateContent`, {
    contents: [{ role: "user", parts: [{ text: photoPrompt(subject.slice(0, 1000), context.slice(0, 200)) }] }],
    generationConfig: { responseModalities: ["IMAGE"], imageConfig: { aspectRatio: "16:9", imageSize: "1K" } },
  });
  const part = j.candidates?.[0]?.content?.parts?.find((p) => !p.thought && p.inlineData?.data);
  const u = j.usageMetadata;
  // Una respuesta sin imagen también puede consumir tokens; si Google no los indica y hay imagen, se cuenta la tarifa de una de 1K.
  const output = u ? (u.candidatesTokenCount ?? 0) + (u.thoughtsTokenCount ?? 0) : part ? 1120 : 0;
  await recordUsage({ ...meta, task: "image" }, IMAGE_MODEL, { input: u?.promptTokenCount ?? 0, output, cacheRead: 0, cacheWrite: 0, webSearches: 0 });
  if (!part) throw new UserError("Gemini no ha querido generar esa imagen. Describe la escena de otra forma.");
  return Buffer.from(part.inlineData!.data!, "base64");
}
