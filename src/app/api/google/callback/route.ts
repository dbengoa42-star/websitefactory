import { cookies } from "next/headers";
import { NextResponse, type NextRequest } from "next/server";
import { getSession, hasRole } from "@/server/auth";
import { safeEqual } from "@/server/crypto";
import { env } from "@/server/env";
import { publicMessage } from "@/server/errors";
import { saveCredentials } from "@/server/integrations/credentials";
import { exchangeCode, Google, SCOPES } from "@/server/integrations/google";
import { log } from "@/server/log";

export async function GET(req: NextRequest) {
  const to = (q: string) => NextResponse.redirect(`${env.appUrl}/integrations?${q}`);
  const s = await getSession();
  if (!s || !hasRole(s.role, "ADMIN")) return NextResponse.redirect(`${env.appUrl}/login`);
  const jar = await cookies();
  const expected = jar.get("awf_oauth")?.value;
  jar.delete({ name: "awf_oauth", path: "/api/google" });
  const { searchParams: q } = req.nextUrl;
  if (!expected || !safeEqual(expected, q.get("state") ?? "")) return to(`error=${encodeURIComponent("La conexión ha caducado. Inténtalo otra vez.")}`);
  const code = q.get("code");
  if (!code) return to(`error=${encodeURIComponent("Has cancelado la conexión con Google.")}`);
  try {
    const r = await exchangeCode(code);
    const missing = SCOPES.filter((x) => x.startsWith("https:") && !r.scopes.includes(x)).map((x) => x.split("/").pop()!);
    await saveCredentials(s.workspace.id, "GOOGLE", { refreshToken: r.refreshToken }, { hint: r.email, missing });
    Google.forget(s.workspace.id);
    await log({ action: "integration.connected", workspaceId: s.workspace.id, userId: s.user.id, detail: { provider: "GOOGLE" } });
    return to("connected=google");
  } catch (e) {
    return to(`error=${encodeURIComponent(publicMessage(e))}`);
  }
}
