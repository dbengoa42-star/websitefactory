import { env } from "@/server/env";
import { safeEqual } from "@/server/crypto";
import { tick } from "@/server/jobs/tick";

export const maxDuration = 300;
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const secret = env.cronSecret;
  if (!secret || !safeEqual(req.headers.get("authorization") ?? "", `Bearer ${secret}`)) return Response.json({ error: "unauthorized" }, { status: 401 });
  return Response.json(await tick(240_000));
}
