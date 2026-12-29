/** Catálogos compartidos entre formularios, IA y generador. */
export const LANGUAGES = { es: "Español", en: "Inglés", pt: "Portugués", fr: "Francés", de: "Alemán", it: "Italiano" } as const;
export type Language = keyof typeof LANGUAGES;

/** `dfs` es el nombre de ubicación que usa DataForSEO. */
export const COUNTRIES: Record<string, { label: string; dfs: string }> = {
  ES: { label: "España", dfs: "Spain" },
  MX: { label: "México", dfs: "Mexico" },
  AR: { label: "Argentina", dfs: "Argentina" },
  CO: { label: "Colombia", dfs: "Colombia" },
  CL: { label: "Chile", dfs: "Chile" },
  PE: { label: "Perú", dfs: "Peru" },
  US: { label: "Estados Unidos", dfs: "United States" },
  GB: { label: "Reino Unido", dfs: "United Kingdom" },
  IE: { label: "Irlanda", dfs: "Ireland" },
  PT: { label: "Portugal", dfs: "Portugal" },
  BR: { label: "Brasil", dfs: "Brazil" },
  FR: { label: "Francia", dfs: "France" },
  DE: { label: "Alemania", dfs: "Germany" },
  AT: { label: "Austria", dfs: "Austria" },
  CH: { label: "Suiza", dfs: "Switzerland" },
  IT: { label: "Italia", dfs: "Italy" },
};

export const SITE_TYPES = {
  blog: "Blog temático",
  guias: "Guías y tutoriales",
  comparativas: "Comparativas y análisis",
  revista: "Revista digital",
  local: "Información local",
} as const;

export const VISUAL_STYLES = {
  editorial: "Editorial",
  minimal: "Minimalista",
  tecnico: "Técnico",
  calido: "Cálido y cercano",
  audaz: "Audaz",
} as const;
export type VisualStyle = keyof typeof VISUAL_STYLES;

export const ARTICLE_STATUS: Record<string, string> = {
  IDEA: "Idea",
  GENERATING: "Generando",
  IN_REVIEW: "En revisión",
  CHANGES_REQUESTED: "Cambios pedidos",
  APPROVED: "Aprobado",
  SCHEDULED: "Programado",
  PUBLISHED: "Publicado",
  ARCHIVED: "Archivado",
};
export const SITE_STATUS: Record<string, string> = { BUILDING: "En construcción", PUBLISHED: "Publicada", UNPUBLISHED: "Despublicada" };
export const IMAGE_MODES: Record<string, string> = { free: "Fotos reales de uso libre", ai: "Fotos generadas con IA", illustration: "Solo ilustraciones abstractas" };
export const INTENTS: Record<string, string> = {
  INFORMATIONAL: "Informativa",
  COMMERCIAL: "Comercial",
  TRANSACTIONAL: "Transaccional",
  NAVIGATIONAL: "Navegacional",
};
export const ADSENSE_STATUS: Record<string, string> = {
  NOT_REQUESTED: "Sin solicitar",
  REQUIRES_REVIEW: "Requiere revisión",
  GETTING_READY: "En revisión por Google",
  READY: "Lista para anuncios",
  NEEDS_ATTENTION: "Necesita atención",
};
export const TASK_STATUS: Record<string, string> = {
  PENDING: "Pendiente",
  RUNNING: "En proceso",
  COMPLETED: "Completado",
  ERROR: "Error",
  NEEDS_REVIEW: "Requiere revisión",
};
export const ROLES: Record<string, string> = { OWNER: "Propietario", ADMIN: "Administrador", EDITOR: "Editor", VIEWER: "Lector" };
export const PLACEMENTS: Record<string, { label: string; help: string }> = {
  BELOW_TITLE: { label: "Debajo del título", help: "Tras el título y la entradilla." },
  IN_CONTENT: { label: "Dentro del contenido", help: "Tras los primeros párrafos." },
  BETWEEN_SECTIONS: { label: "Entre secciones", help: "Antes de un encabezado, con al menos 250 palabras entre anuncios y un máximo de tres." },
  SIDEBAR: { label: "Barra lateral", help: "Solo en pantallas anchas." },
  END: { label: "Final del artículo", help: "Tras las preguntas frecuentes." },
};
/** Precios por millón de tokens en USD (platform.claude.com, consultado en diciembre de 2026). */
export const AI_MODELS: Record<string, { label: string; input: number; output: number; cacheRead: number }> = {
  "claude-opus-5-6": { label: "Claude Opus 5.6 (máxima calidad)", input: 4, output: 20, cacheRead: 0.2 },
  "claude-sonnet-5-6": { label: "Claude Sonnet 5.6 (equilibrado)", input: 2, output: 10, cacheRead: 0.1 },
};
