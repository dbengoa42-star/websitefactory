import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getSession, hasRole } from "@/server/auth";
import { randomToken } from "@/server/crypto";
import { env } from "@/server/env";
import { publicMessage } from "@/server/errors";
import { authUrl } from "@/server/integrations/google";

export async function GET() {
  const s = await getSession();
  const back = (error: string) => NextResponse.redirect(`${env.appUrl}/integrations?error=${encodeURIComponent(error)}`);
  if (!s) return NextResponse.redirect(`${env.appUrl}/login`);
  if (!hasRole(s.role, "ADMIN")) return back("Tu rol no permite conectar cuentas.");
  try {
    const state = randomToken();
    const url = authUrl(state);
    (await cookies()).set("awf_oauth", state, { httpOnly: true, sameSite: "lax", secure: env.appUrl.startsWith("https"), path: "/api/google", maxAge: 600 });
    return NextResponse.redirect(url);
  } catch (e) {
    return back(publicMessage(e));
  }
}
