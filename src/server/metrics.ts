import "server-only";
import { db } from "./db";

export type Totals = { clicks: number; impressions: number; ctr: number | null; sessions: number; earnings: number; currency: string | null; mixedCurrency: boolean; adImpressions: number; adClicks: number; adCtr: number | null; rpm: number | null; hasSearch: boolean; hasAnalytics: boolean; hasAdsense: boolean };
export type DayPoint = { date: string; clicks: number | null; earnings: number | null };

export async function metricsFor(siteIds: string[], days: number) {
  const from = new Date(Date.now() - days * 864e5);
  const rows = siteIds.length ? await db.dailyMetric.findMany({ where: { siteId: { in: siteIds }, date: { gte: from } }, orderBy: { date: "asc" } }) : [];
  const totals = (list: typeof rows): Totals => {
    const sum = (src: string, k: "clicks" | "impressions" | "pageViews") => list.reduce((n, r) => n + (r.source === src ? r[k] : 0), 0);
    const ads = list.filter((r) => r.source === "ADSENSE");
    const currencies = new Set(ads.map((r) => r.currency).filter(Boolean));
    const earnings = ads.reduce((n, r) => n + Number(r.earnings ?? 0), 0);
    const clicks = sum("SEARCH_CONSOLE", "clicks"), impressions = sum("SEARCH_CONSOLE", "impressions"), views = sum("ADSENSE", "pageViews"), adI = sum("ADSENSE", "impressions"), adC = sum("ADSENSE", "clicks");
    const has = (s: string) => list.some((r) => r.source === s);
    return { clicks, impressions, ctr: impressions ? clicks / impressions : null, sessions: sum("ANALYTICS", "clicks"), earnings, currency: [...currencies][0] ?? null, mixedCurrency: currencies.size > 1, adImpressions: adI, adClicks: adC, adCtr: adI ? adC / adI : null, rpm: views ? (earnings / views) * 1000 : null, hasSearch: has("SEARCH_CONSOLE"), hasAnalytics: has("ANALYTICS"), hasAdsense: has("ADSENSE") };
  };
  const byDay = new Map<string, DayPoint>();
  for (const r of rows) {
    const date = r.date.toISOString().slice(0, 10);
    const p = byDay.get(date) ?? { date, clicks: null, earnings: null };
    if (r.source === "SEARCH_CONSOLE") p.clicks = (p.clicks ?? 0) + r.clicks;
    if (r.source === "ADSENSE") p.earnings = (p.earnings ?? 0) + Number(r.earnings ?? 0);
    byDay.set(date, p);
  }
  return { total: totals(rows), daily: [...byDay.values()], bySite: new Map(siteIds.map((id) => [id, totals(rows.filter((r) => r.siteId === id))])) };
}

/** Artículos publicados por semana, a partir de los datos propios. */
export async function publishedPerWeek(siteIds: string[], weeks = 12) {
  const start = new Date();
  start.setUTCHours(0, 0, 0, 0);
  start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7) - (weeks - 1) * 7);
  const list = siteIds.length ? await db.article.findMany({ where: { siteId: { in: siteIds }, status: "PUBLISHED", publishedAt: { gte: start } }, select: { publishedAt: true } }) : [];
  return Array.from({ length: weeks }, (_, i) => {
    const a = +start + i * 7 * 864e5;
    return { date: new Date(a).toISOString().slice(0, 10), value: list.filter((x) => +x.publishedAt! >= a && +x.publishedAt! < a + 7 * 864e5).length };
  });
}
