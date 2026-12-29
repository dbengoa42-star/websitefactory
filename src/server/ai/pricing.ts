import { formatMoney } from "@/lib/utils";
export { AI_MODELS } from "@/lib/options";
/** Modelo de imágenes de Google y su tarifa por millón de tokens en USD (ai.google.dev, consultada en diciembre de 2026). Una imagen de 1K ocupa 1.120 tokens. */
export const IMAGE_MODEL = "gemini-3.1-flash-image";
export const IMAGE_PRICE = { input: 0.5, output: 60, cacheRead: 0.5 };
export const formatMoneyUsd = (n: number) => formatMoney(n, "USD");
