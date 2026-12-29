/** Puntuación de nichos. Función pura: la comparten el servidor, las pantallas y las pruebas. */
export type NicheScores = { demand: number; ease: number; ads: number; breadth: number; safety: number };
export type NicheMetrics = { volume: number; cpc: number | null; difficulty: number | null; keywords: number };

export const NICHE_CRITERIA: { key: keyof NicheScores; label: string; weight: number }[] = [
  { key: "demand", label: "Interés", weight: 30 },
  { key: "ease", label: "Facilidad", weight: 25 },
  { key: "ads", label: "Publicidad", weight: 20 },
  { key: "breadth", label: "Recorrido", weight: 15 },
  { key: "safety", label: "Seguridad", weight: 10 },
];
const clamp = (n: number) => Math.min(1, Math.max(0, n));

/** 0–100. Con métricas reales, el volumen, la dificultad y el CPC sustituyen a la valoración de la IA en su criterio. */
export function nicheScore(s: NicheScores, m?: NicheMetrics | null): number {
  const v = Object.fromEntries(NICHE_CRITERIA.map((c) => [c.key, clamp((s[c.key] - 1) / 4)])) as NicheScores;
  if (m) {
    v.demand = clamp(Math.log10(m.volume + 1) / 5);
    if (m.difficulty !== null) v.ease = clamp(1 - m.difficulty / 100);
    if (m.cpc !== null) v.ads = (v.ads + clamp(m.cpc / 2)) / 2;
  }
  return Math.round(NICHE_CRITERIA.reduce((n, c) => n + v[c.key] * c.weight, 0));
}

/** Resume las métricas de las búsquedas de ejemplo. Sin ningún volumen conocido no hay datos. */
export function summarizeMetrics(phrases: string[], rows: { phrase: string; volume: number | null; cpc: number | null; difficulty: number | null }[]): NicheMetrics | null {
  const by = new Map(rows.map((r) => [r.phrase.toLowerCase(), r]));
  const own = [...new Set(phrases.map((p) => p.trim().toLowerCase()))].flatMap((p) => by.get(p) ?? []);
  const vol = own.flatMap((r) => r.volume ?? []);
  if (!vol.length) return null;
  const cpc = own.flatMap((r) => r.cpc ?? []).sort((a, b) => a - b), kd = own.flatMap((r) => r.difficulty ?? []);
  const mid = Math.floor(cpc.length / 2);
  return {
    volume: vol.reduce((a, b) => a + b, 0), keywords: vol.length,
    cpc: cpc.length ? (cpc.length % 2 ? cpc[mid]! : (cpc[mid - 1]! + cpc[mid]!) / 2) : null,
    difficulty: kd.length ? Math.round(kd.reduce((a, b) => a + b, 0) / kd.length) : null,
  };
}

/** Ordena de mejor a peor. Solo puntúa con datos si los hay de todos: mezclar bases haría injusta la comparación. */
export function rankNiches<T extends NicheScores & { keywords: string[] }>(niches: T[], rows: Parameters<typeof summarizeMetrics>[1]) {
  const all = niches.map((n) => ({ niche: n, metrics: summarizeMetrics(n.keywords, rows) }));
  const withData = all.length > 0 && all.every((x) => x.metrics);
  return { withData, list: all.map((x) => ({ ...x, score: nicheScore(x.niche, withData ? x.metrics : null) })).sort((a, b) => b.score - a.score) };
}

export function studyTitle(s: { interests: string; candidates: string[] }) {
  const t = s.candidates.length ? `Comparar: ${s.candidates.join(", ")}` : s.interests ? `Ideas sobre ${s.interests}` : "Ideas de temas variados";
  return t.length > 90 ? `${t.slice(0, 89).trimEnd()}…` : t;
}
