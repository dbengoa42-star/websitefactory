import { z } from "zod";
import { FONT_KEYS, LAYOUT_KEYS, LOGO_SHAPES } from "@/lib/site-config";

const intent = z.enum(["INFORMATIONAL", "COMMERCIAL", "TRANSACTIONAL", "NAVIGATIONAL"]);
const level = z.enum(["alta", "media", "baja"]);

export const nicheReportSchema = z.object({
  summary: z.string().describe("Diagnóstico del nicho en 3-5 frases"),
  audience: z.string(),
  monetization: z.object({
    assessment: z.string().describe("Encaje con publicidad contextual, razonado y sin cifras inventadas"),
    adFit: level,
    policyRisks: z.array(z.string()).describe("Riesgos frente a las políticas de AdSense o temas YMYL; vacío si no hay"),
    seasonality: z.string(),
  }),
  subniches: z.array(z.object({ name: z.string(), description: z.string(), opportunity: level, reason: z.string() })),
  competitors: z.array(z.object({ name: z.string(), url: z.string().describe("URL aparecida en la investigación"), note: z.string() })),
  contentGaps: z.array(z.string()).describe("Preguntas o necesidades mal cubiertas por lo que ya existe"),
  clusters: z.array(
    z.object({
      name: z.string(),
      keywords: z.array(z.object({ phrase: z.string(), intent, potential: z.int().describe("1 a 5: potencial comercial estimado") })),
      articleIdeas: z.array(z.object({ title: z.string(), primaryKeyword: z.string(), angle: z.string().describe("Qué aporta que no aporten los demás") })),
    }),
  ),
});
export type NicheReport = z.infer<typeof nicheReportSchema>;

export const blueprintSchema = z.object({
  name: z.string().describe("Nombre de la web; respeta el que haya dado el usuario"),
  tagline: z.string(),
  description: z.string().describe("Meta description de la portada, 120-155 caracteres"),
  theme: z.object({
    primary: z.string().describe("Hex #rrggbb"),
    accent: z.string().describe("Hex #rrggbb"),
    background: z.string().describe("Hex #rrggbb, claro"),
    surface: z.string().describe("Hex #rrggbb, ligeramente distinto del fondo"),
    text: z.string().describe("Hex #rrggbb, oscuro"),
    headingFont: z.enum(FONT_KEYS),
    bodyFont: z.enum(FONT_KEYS),
    radius: z.int().describe("0 a 24"),
    layout: z.enum(LAYOUT_KEYS),
  }),
  logo: z.object({ shape: z.enum(LOGO_SHAPES), monogram: z.string().describe("1 o 2 letras") }),
  categories: z.array(z.object({ name: z.string(), description: z.string() })).describe("De 3 a 6 categorías"),
});
export type Blueprint = z.infer<typeof blueprintSchema>;

export const pagesSchema = z.object({
  homeHtml: z.string().describe("Presentación breve de la portada, 60-120 palabras"),
  aboutHtml: z.string().describe("Página sobre nosotros, 250-400 palabras"),
  contactHtml: z.string().describe("Introducción a la página de contacto, 40-80 palabras"),
});

export const planSchema = z.object({
  articles: z.array(
    z.object({
      title: z.string(),
      primaryKeyword: z.string(),
      secondaryKeywords: z.array(z.string()),
      intent,
      category: z.string().describe("Nombre exacto de una categoría existente"),
      brief: z.string().describe("Pregunta que resuelve, puntos imprescindibles y aportación original"),
    }),
  ),
});

export const articleSchema = z.object({
  title: z.string(),
  metaTitle: z.string().describe("Máximo 60 caracteres"),
  metaDescription: z.string().describe("120-155 caracteres"),
  excerpt: z.string().describe("Entradilla de 1-2 frases"),
  contentHtml: z.string(),
  faq: z.array(z.object({ question: z.string(), answer: z.string().describe("Texto plano") })),
  sourceUrls: z.array(z.string()).describe("URLs de las fuentes realmente usadas, copiadas de la lista"),
  imageQuery: z.string().describe("2-4 palabras en inglés para buscar una foto en Wikimedia Commons"),
  imageAlt: z.string(),
});
export type ArticleDraft = z.infer<typeof articleSchema>;

export const reviewSchema = z.object({
  issues: z.array(z.object({ severity: level, quote: z.string(), problem: z.string(), suggestion: z.string() })),
});

export const translationSchema = z.object({ html: z.string() });
