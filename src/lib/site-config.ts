import { z } from "zod";

/** Forma de las columnas JSON de Site. Se validan al leer y al escribir. */
export const hex = z.string().regex(/^#[0-9a-fA-F]{6}$/, "Color hexadecimal, por ejemplo #1f6feb");

export const FONTS = {
  inter: { label: "Inter", stack: `"Inter",system-ui,sans-serif` },
  manrope: { label: "Manrope", stack: `"Manrope",system-ui,sans-serif` },
  "dm-sans": { label: "DM Sans", stack: `"DM Sans",system-ui,sans-serif` },
  "nunito-sans": { label: "Nunito Sans", stack: `"Nunito Sans",system-ui,sans-serif` },
  "space-grotesk": { label: "Space Grotesk", stack: `"Space Grotesk",system-ui,sans-serif` },
  "source-serif-4": { label: "Source Serif 4", stack: `"Source Serif 4",Georgia,serif` },
  lora: { label: "Lora", stack: `"Lora",Georgia,serif` },
  "playfair-display": { label: "Playfair Display", stack: `"Playfair Display",Georgia,serif` },
  fraunces: { label: "Fraunces", stack: `"Fraunces",Georgia,serif` },
} as const;
export type FontKey = keyof typeof FONTS;
export const FONT_KEYS = Object.keys(FONTS) as [FontKey, ...FontKey[]];

export const LAYOUTS = { grid: "Cuadrícula", magazine: "Portada con destacado", list: "Lista" } as const;
export const LAYOUT_KEYS = ["grid", "magazine", "list"] as const;

export const themeSchema = z.object({
  primary: hex.default("#1f5eff"),
  accent: hex.default("#f59e0b"),
  background: hex.default("#ffffff"),
  surface: hex.default("#f5f6f8"),
  text: hex.default("#16181d"),
  headingFont: z.enum(FONT_KEYS).default("inter"),
  bodyFont: z.enum(FONT_KEYS).default("inter"),
  radius: z.number().int().min(0).max(24).default(10),
  layout: z.enum(LAYOUT_KEYS).default("grid"),
});
export type Theme = z.infer<typeof themeSchema>;

export const LOGO_SHAPES = ["circulo", "cuadrado", "arco", "hoja", "ondas", "diagonal", "anillo", "bloques"] as const;
export const brandSchema = z.object({
  logoShape: z.enum(LOGO_SHAPES).default("circulo"),
  monogram: z.string().max(2).default(""),
  showName: z.boolean().default(true),
});
export type Brand = z.infer<typeof brandSchema>;

/** Rutas internas ("/algo") o enlaces https. Impide esquemas como javascript:. */
export const linkHref = z.string().trim().max(500).regex(/^(\/(?!\/)|https?:\/\/)/, "Usa una ruta que empiece por / o una URL https");
export const linkSchema = z.object({ label: z.string().trim().min(1).max(60), href: linkHref });
export type Link = z.infer<typeof linkSchema>;
export const navSchema = z.array(linkSchema).max(12);
export const footerSchema = z.object({ text: z.string().max(500).default(""), links: z.array(linkSchema).max(12).default([]) });

export const legalSchema = z.object({
  ownerName: z.string().trim().max(150).default(""),
  taxId: z.string().trim().max(40).default(""),
  address: z.string().trim().max(250).default(""),
  email: z.union([z.literal(""), z.email("Email no válido")]).default(""),
});
export type Legal = z.infer<typeof legalSchema>;

export const seoSchema = z.object({
  titleSuffix: z.boolean().default(true),
  indexable: z.boolean().default(true),
  verificationTag: z.string().trim().max(200).regex(/^[\w=+/-]*$/, "Pega solo el código, no la etiqueta entera").default(""),
  twitter: z.string().trim().max(30).regex(/^(@\w+)?$/, "Formato @usuario").default(""),
  articlesPerWeek: z.number().int().min(1).max(14).default(3),
  /** Genera el borrador tres días antes de la fecha del calendario. Siempre pasa por revisión. */
  autoGenerate: z.boolean().default(false),
});
export type SeoConfig = z.infer<typeof seoSchema>;

export const faqSchema = z.array(z.object({ question: z.string().trim().min(1).max(300), answer: z.string().trim().min(1).max(3000) })).max(20);
export type Faq = z.infer<typeof faqSchema>;
export const sourcesSchema = z.array(z.object({ title: z.string().trim().min(1).max(300), url: z.url({ protocol: /^https?$/ }) })).max(30);
export type Sources = z.infer<typeof sourcesSchema>;

export const reviewNotesSchema = z.array(
  z.object({ severity: z.enum(["alta", "media", "baja"]), quote: z.string(), problem: z.string(), suggestion: z.string() }),
);
export type ReviewNotes = z.infer<typeof reviewNotesSchema>;

/** Lee un JSON guardado sin romper la página si una versión antigua no encaja. */
export function readJson<T extends z.ZodType>(schema: T, value: unknown, fallback: z.input<T>): z.output<T> {
  const r = schema.safeParse(value);
  return r.success ? r.data : schema.parse(fallback);
}

export const PUBLISHER_ID = /^(?:ca-)?(pub-\d{16})$/;
export const HOSTNAME = /^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
