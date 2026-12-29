import { NextResponse, type NextRequest } from "next/server";

const hostOf = (u?: string) => { try { return u ? new URL(u.includes("://") ? u : `https://${u}`).host : null; } catch { return null; } };

/** Hosts en los que responde el panel. Cualquier otro se trata como una web publicada. */
function isAppHost(host: string) {
  if (/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host)) return true;
  return [process.env.APP_URL, process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL].some((u) => hostOf(u) === host);
}

export function proxy(req: NextRequest) {
  const host = (req.headers.get("host") ?? "").toLowerCase();
  const { pathname, search } = req.nextUrl;
  if (!isAppHost(host)) return NextResponse.rewrite(new URL(`/s/${encodeURIComponent(host)}${pathname}${search}`, req.url));
  // Las webs no deben ejecutarse nunca en el origen del panel.
  if (pathname === "/s" || pathname.startsWith("/s/")) return new NextResponse("Not found", { status: 404 });
  const res = NextResponse.next();
  res.headers.set("X-Content-Type-Options", "nosniff");
  res.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  if (!pathname.startsWith("/preview/")) {
    res.headers.set("Content-Security-Policy", "frame-ancestors 'none'; base-uri 'self'; object-src 'none'");
    res.headers.set("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
  }
  if (process.env.APP_URL?.startsWith("https://")) res.headers.set("Strict-Transport-Security", "max-age=31536000");
  return res;
}

export const config = { matcher: "/:path*" };
