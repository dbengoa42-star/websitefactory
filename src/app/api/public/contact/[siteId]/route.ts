import { z } from "zod";
import { db } from "@/server/db";
import { sha256 } from "@/server/crypto";
import { clientIp } from "@/server/auth";
import { rateLimit } from "@/server/ratelimit";

const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "POST", "Access-Control-Allow-Headers": "Content-Type" };
const schema = z.object({ name: z.string().trim().min(1).max(100), email: z.email().max(200), message: z.string().trim().min(10).max(5000), website: z.string().optional(), accept: z.literal("1") });

export const OPTIONS = () => new Response(null, { status: 204, headers: CORS });

export async function POST(req: Request, { params }: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await params;
  const isJson = req.headers.get("content-type")?.includes("application/json");
  const reply = (ok: boolean, status: number) =>
    isJson ? Response.json({ ok }, { status, headers: CORS }) : new Response(ok ? "Mensaje enviado. Ya puedes volver a la web." : "No se ha podido enviar el mensaje.", { status, headers: { "Content-Type": "text/plain; charset=utf-8" } });
  if (Number(req.headers.get("content-length") ?? 0) > 20_000) return reply(false, 413);
  const raw = await (isJson ? req.json() : req.formData().then((f) => Object.fromEntries(f))).catch(() => null);
  const d = schema.safeParse(raw);
  if (!d.success) return reply(false, 400);
  if (d.data.website) return reply(true, 200); // campo trampa: lo rellenan los bots
  const site = await db.site.findFirst({ where: { id: siteId, status: "PUBLISHED" }, select: { id: true } });
  if (!site) return reply(false, 404);
  if (!(await rateLimit(`contact:${sha256(await clientIp())}`, 5, 3600)) || !(await rateLimit(`contact-site:${siteId}`, 200, 86400))) return reply(false, 429);
  const { name, email, message } = d.data;
  await db.contactMessage.create({ data: { siteId, name, email, message } });
  return reply(true, 200);
}
