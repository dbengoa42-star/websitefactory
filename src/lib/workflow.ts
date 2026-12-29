export const STEPS = [
  { key: "intake", label: "Introducir nicho" },
  { key: "research", label: "Investigar mercado" },
  { key: "architecture", label: "Definir arquitectura" },
  { key: "design", label: "Crear diseño" },
  { key: "pages", label: "Generar páginas" },
  { key: "calendar", label: "Crear calendario editorial" },
  { key: "articles", label: "Generar artículos" },
  { key: "review", label: "Revisar contenido" },
  { key: "seo", label: "Optimizar SEO" },
  { key: "compliance", label: "Revisar cumplimiento" },
  { key: "adsense", label: "Configurar AdSense" },
  { key: "publish", label: "Publicar" },
] as const;
export type StepKey = (typeof STEPS)[number]["key"];
