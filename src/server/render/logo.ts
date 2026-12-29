import { onColor } from "@/lib/color";
import type { Brand, Theme } from "@/lib/site-config";
import { esc } from "./html";

/** Símbolo del logotipo como SVG: una forma geométrica con la paleta de la web. */
export function logoSymbol(brand: Brand, theme: Theme, name: string, size = 36): string {
  const { primary: p, accent: a } = theme;
  const mono = esc((brand.monogram || name.trim().charAt(0) || "•").toUpperCase());
  const ink = onColor(p);
  const shapes: Record<Brand["logoShape"], string> = {
    circulo: `<circle cx="20" cy="20" r="20" fill="${p}"/><circle cx="33" cy="7" r="5" fill="${a}"/>`,
    cuadrado: `<rect width="40" height="40" rx="10" fill="${p}"/><rect x="29" y="29" width="7" height="7" rx="2" fill="${a}"/>`,
    arco: `<path d="M0 40V20a20 20 0 0 1 40 0v20z" fill="${p}"/><rect y="36" width="40" height="4" fill="${a}"/>`,
    hoja: `<path d="M0 0h20a20 20 0 0 1 20 20v20H20A20 20 0 0 1 0 20z" fill="${p}"/><circle cx="6" cy="6" r="3" fill="${a}"/>`,
    ondas: `<rect width="40" height="40" rx="8" fill="${p}"/><path d="M0 33q5-5 10 0t10 0 10 0 10 0v-1 8H0z" fill="${a}"/>`,
    diagonal: `<rect width="40" height="40" rx="6" fill="${p}"/><path d="M40 26v8a6 6 0 0 1-6 6h-8z" fill="${a}"/>`,
    anillo: `<circle cx="20" cy="20" r="18" fill="${p}"/><circle cx="20" cy="20" r="19" fill="none" stroke="${a}" stroke-width="2"/>`,
    bloques: `<path d="M0 0h40v28H28v12H0z" fill="${p}"/><rect x="31" y="31" width="9" height="9" fill="${a}"/>`,
  };
  const fs = mono.replace(/&[^;]+;/g, "x").length > 1 ? 16 : 21;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 40 40" aria-hidden="true">${shapes[brand.logoShape]}<text x="20" y="20.5" dy=".35em" text-anchor="middle" font-family="system-ui,sans-serif" font-weight="700" font-size="${fs}" fill="${ink}">${mono}</text></svg>`;
}
