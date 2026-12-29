import type { Brand, Faq, Legal, SeoConfig, Sources, Theme } from "@/lib/site-config";

export type ImageData = { id: string; widths: { w: number; h: number }[]; alt: string; attribution?: string | null; license?: string | null; sourceUrl?: string | null; /** Generada con IA: se indica al pie. */ ai?: boolean };
export type RArticle = {
  id: string; title: string; slug: string; excerpt: string; contentHtml: string; metaTitle: string; metaDescription: string;
  faq: Faq; sources: Sources; categorySlug: string | null; image: ImageData | null; imageAlt: string; authorName: string; publishedAt: Date; updatedAt: Date; keywords: string[];
};
export type RPage = { type: "HOME" | "ABOUT" | "CONTACT" | "PRIVACY" | "COOKIES" | "LEGAL" | "CUSTOM"; title: string; slug: string; contentHtml: string; metaTitle: string; metaDescription: string; updatedAt: Date };
export type RSlot = { placement: "BELOW_TITLE" | "IN_CONTENT" | "BETWEEN_SECTIONS" | "SIDEBAR" | "END"; slotId: string; enabled: boolean; device: "ALL" | "MOBILE" | "DESKTOP" };
export type Link = { label: string; href: string };

/** Todo lo que necesita el generador. Es independiente de la base de datos. */
export type SiteData = {
  id: string; name: string; tagline: string; description: string; language: string; country: string;
  theme: Theme; brand: Brand; nav: Link[]; footer: { text: string; links: Link[] }; seo: SeoConfig; legal: Legal;
  categories: { name: string; slug: string; description: string }[];
  pages: RPage[]; articles: RArticle[]; images: Map<string, ImageData>; slots: RSlot[]; redirects: { from: string; to: string }[];
  publisherId: string | null; adsEnabled: boolean; autoAds: boolean; consentMode: "GOOGLE_CMP" | "BUILTIN"; adsTxtExtra: string; gaMeasurementId: string | null;
};
export type RenderOptions = {
  /** https://dominio, sin barra final */
  origin: string;
  /** Prefijo de rutas para la vista previa */
  basePath?: string;
  /** Muestra huecos de anuncios sin cargar scripts de terceros */
  preview?: boolean;
  /** Origen del panel, que recibe el formulario de contacto */
  apiOrigin: string;
  /** Webs sin servidor: el contacto es un correo en lugar del formulario. */
  contactEmail?: string;
};
export type RenderedFile = { path: string; contentType: string; body: string; status?: number; location?: string };
