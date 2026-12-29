import "server-only";
import type { AdsenseStatus } from "@/generated/prisma/enums";
import type { Site } from "@/generated/prisma/client";
import { PUBLISHER_ID } from "@/lib/site-config";
import { db } from "../db";
import { env } from "../env";
import { PermanentError, UserError } from "../errors";
import { getCredentials, markIntegrationError } from "./credentials";

export const SCOPES = ["openid", "email", "https://www.googleapis.com/auth/adsense.readonly", "https://www.googleapis.com/auth/webmasters", "https://www.googleapis.com/auth/analytics.readonly"];
export const redirectUri = () => `${env.appUrl}/api/google/callback`;

function app() {
  if (!env.googleClientId || !env.googleClientSecret) throw new PermanentError("Faltan GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET en el servidor.");
  return { client_id: env.googleClientId, client_secret: env.googleClientSecret };
}

export function authUrl(state: string) {
  return `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({ client_id: app().client_id, redirect_uri: redirectUri(), response_type: "code", scope: SCOPES.join(" "), access_type: "offline", prompt: "consent", state })}`;
}

type TokenResponse = { access_token: string; refresh_token?: string; expires_in: number; id_token?: string; scope?: string; error?: string };
async function token(params: Record<string, string>): Promise<TokenResponse> {
  const r = await fetch("https://oauth2.googleapis.com/token", { method: "POST", body: new URLSearchParams({ ...app(), ...params }), signal: AbortSignal.timeout(20_000) }).catch(() => null);
  if (!r) throw new UserError("No se pudo conectar con Google.");
  const j = (await r.json()) as TokenResponse;
  if (!r.ok) throw j.error === "invalid_grant" ? new PermanentError("El permiso de Google ha caducado. Vuelve a conectar la cuenta.") : new UserError(`Google: ${j.error ?? r.status}`);
  return j;
}

export async function exchangeCode(code: string) {
  const t = await token({ code, grant_type: "authorization_code", redirect_uri: redirectUri() });
  if (!t.refresh_token) throw new UserError("Google no devolvió un permiso permanente. Vuelve a intentarlo.");
  // El id_token llega directamente de Google por TLS; solo se lee el email para mostrarlo.
  const claims = t.id_token ? (JSON.parse(Buffer.from(t.id_token.split(".")[1]!, "base64url").toString()) as { email?: string }) : {};
  return { refreshToken: t.refresh_token, email: claims.email ?? "", scopes: (t.scope ?? "").split(" ") };
}

const tokens = new Map<string, { value: string; exp: number }>();

export class Google {
  constructor(private workspaceId: string) {}

  private async access() {
    const hit = tokens.get(this.workspaceId);
    if (hit && hit.exp > Date.now()) return hit.value;
    const c = await getCredentials(this.workspaceId, "GOOGLE");
    if (!c) throw new PermanentError("Conecta tu cuenta de Google en Integraciones.");
    try {
      const t = await token({ refresh_token: c.refreshToken, grant_type: "refresh_token" });
      tokens.set(this.workspaceId, { value: t.access_token, exp: Date.now() + (t.expires_in - 120) * 1000 });
      return t.access_token;
    } catch (e) {
      if (e instanceof PermanentError) await markIntegrationError(this.workspaceId, "GOOGLE", e.message);
      throw e;
    }
  }
  static forget = (workspaceId: string) => tokens.delete(workspaceId);

  private async call<T>(url: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
    const r = await fetch(url, { method: init.method ?? "GET", headers: { Authorization: `Bearer ${await this.access()}`, "Content-Type": "application/json" }, body: init.body ? JSON.stringify(init.body) : undefined, signal: AbortSignal.timeout(30_000) }).catch((e) => { if (e instanceof UserError) throw e; return null; });
    if (!r) throw new UserError("No se pudo conectar con Google.");
    const text = await r.text();
    const j = text ? JSON.parse(text) : {};
    if (!r.ok) throw new UserError(`Google: ${j.error?.message ?? `error ${r.status}`}`);
    return j as T;
  }

  // ── Search Console
  async properties() {
    const r = await this.call<{ siteEntry?: { siteUrl: string; permissionLevel: string }[] }>("https://www.googleapis.com/webmasters/v3/sites");
    return (r.siteEntry ?? []).filter((s) => s.permissionLevel !== "siteUnverifiedUser").map((s) => s.siteUrl);
  }
  async submitSitemap(property: string, sitemapUrl: string) {
    await this.call(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(property)}/sitemaps/${encodeURIComponent(sitemapUrl)}`, { method: "PUT" });
  }
  async inspect(property: string, url: string) {
    const r = await this.call<{ inspectionResult?: { indexStatusResult?: { verdict?: string; coverageState?: string; lastCrawlTime?: string } } }>("https://searchconsole.googleapis.com/v1/urlInspection/index:inspect", { method: "POST", body: { siteUrl: property, inspectionUrl: url, languageCode: "es" } });
    return r.inspectionResult?.indexStatusResult ?? {};
  }
  async searchByDay(property: string, start: string, end: string) {
    const r = await this.call<{ rows?: { keys: string[]; clicks: number; impressions: number }[] }>(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(property)}/searchAnalytics/query`, { method: "POST", body: { startDate: start, endDate: end, dimensions: ["date"], rowLimit: 1000 } });
    return (r.rows ?? []).map((x) => ({ date: x.keys[0]!, clicks: x.clicks, impressions: x.impressions, pageViews: 0 }));
  }

  // ── Analytics 4
  async organicByDay(propertyId: string, start: string, end: string) {
    const r = await this.call<{ rows?: { dimensionValues: { value: string }[]; metricValues: { value: string }[] }[] }>(`https://analyticsdata.googleapis.com/v1beta/properties/${propertyId}:runReport`, {
      method: "POST",
      body: { dateRanges: [{ startDate: start, endDate: end }], dimensions: [{ name: "date" }], metrics: [{ name: "sessions" }, { name: "screenPageViews" }], dimensionFilter: { filter: { fieldName: "sessionDefaultChannelGroup", stringFilter: { value: "Organic Search" } } } },
    });
    return (r.rows ?? []).map((x) => ({ date: x.dimensionValues[0]!.value.replace(/(\d{4})(\d\d)(\d\d)/, "$1-$2-$3"), clicks: +x.metricValues[0]!.value, impressions: 0, pageViews: +x.metricValues[1]!.value }));
  }

  // ── AdSense (solo lectura)
  async adsenseAccount(publisherId: string | null) {
    const r = await this.call<{ accounts?: { name: string }[] }>("https://adsense.googleapis.com/v2/accounts");
    const pub = publisherId ? PUBLISHER_ID.exec(publisherId)?.[1] : null;
    return pub ? (r.accounts ?? []).find((a) => a.name === `accounts/${pub}`)?.name : r.accounts?.[0]?.name;
  }
  async adsenseSites(account: string) {
    return (await this.call<{ sites?: { domain: string; state: string }[] }>(`https://adsense.googleapis.com/v2/${account}/sites?pageSize=1000`)).sites ?? [];
  }
  async adsenseByDay(account: string, domain: string, start: string, end: string) {
    const q = new URLSearchParams({ dateRange: "CUSTOM", dimensions: "DATE", filters: `OWNED_SITE_DOMAIN_NAME==${domain}` });
    for (const [p, d] of [["startDate", start], ["endDate", end]] as const) {
      const [y, m, day] = d.split("-").map(Number);
      q.set(`${p}.year`, String(y)); q.set(`${p}.month`, String(m)); q.set(`${p}.day`, String(day));
    }
    for (const m of ["ESTIMATED_EARNINGS", "IMPRESSIONS", "CLICKS", "PAGE_VIEWS"]) q.append("metrics", m);
    const r = await this.call<{ headers?: { name: string; currencyCode?: string }[]; rows?: { cells: { value?: string }[] }[] }>(`https://adsense.googleapis.com/v2/${account}/reports:generate?${q}`);
    const currency = r.headers?.find((h) => h.name === "ESTIMATED_EARNINGS")?.currencyCode ?? null;
    return (r.rows ?? []).map(({ cells: c }) => ({ date: c[0]!.value!, earnings: +(c[1]?.value ?? 0), currency, impressions: +(c[2]?.value ?? 0), clicks: +(c[3]?.value ?? 0), pageViews: +(c[4]?.value ?? 0) }));
  }
}

const day = (offset: number) => new Date(Date.now() - offset * 864e5).toISOString().slice(0, 10);
const STATES = ["REQUIRES_REVIEW", "GETTING_READY", "READY", "NEEDS_ATTENTION"];

/** Trae datos reales de cada servicio conectado. Lo que falla se informa; no se rellena nada. */
export async function syncSiteMetrics(site: Site, primaryDomain: string | null, days = 30): Promise<{ done: string[]; errors: string[] }> {
  const g = new Google(site.workspaceId);
  const start = day(days), end = day(0);
  const done: string[] = [], errors: string[] = [];
  const save = async (source: "SEARCH_CONSOLE" | "ANALYTICS" | "ADSENSE", rows: { date: string; clicks: number; impressions: number; pageViews: number; earnings?: number; currency?: string | null }[]) => {
    await db.$transaction(rows.map(({ date, ...v }) => {
      const key = { siteId: site.id, date: new Date(date), source };
      return db.dailyMetric.upsert({ where: { siteId_date_source: key }, create: { ...key, ...v }, update: v });
    }));
  };
  const step = async (name: string, fn: () => Promise<void>) => {
    try { await fn(); done.push(name); } catch (e) {
      if (e instanceof PermanentError) throw e;
      errors.push(`${name}: ${e instanceof UserError ? e.message : "error inesperado"}`);
      if (!(e instanceof UserError)) console.error(e);
    }
  };
  if (site.gscProperty) await step("Search Console", async () => save("SEARCH_CONSOLE", await g.searchByDay(site.gscProperty!, start, end)));
  if (site.ga4PropertyId) await step("Analytics", async () => save("ANALYTICS", await g.organicByDay(site.ga4PropertyId!, start, end)));
  if (site.publisherId && primaryDomain) await step("AdSense", async () => {
    const account = await g.adsenseAccount(site.publisherId);
    if (!account) throw new UserError("la cuenta de Google conectada no tiene ese Publisher ID");
    // AdSense registra el dominio raíz aunque la web viva en www.
    const s = (await g.adsenseSites(account)).find((x) => primaryDomain === x.domain || primaryDomain.endsWith(`.${x.domain}`));
    await db.site.update({ where: { id: site.id }, data: { adsenseStatus: s && STATES.includes(s.state) ? (s.state as AdsenseStatus) : "NOT_REQUESTED", adsenseSyncedAt: new Date() } });
    if (s) await save("ADSENSE", await g.adsenseByDay(account, s.domain, start, end));
  });
  return { done, errors };
}
