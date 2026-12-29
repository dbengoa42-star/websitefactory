type RGB = [number, number, number];
const toRgb = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
const toHex = (c: RGB) => "#" + c.map((v) => Math.round(Math.min(255, Math.max(0, v))).toString(16).padStart(2, "0")).join("");

export function luminance(h: string) {
  const [r, g, b] = toRgb(h).map((v) => {
    const s = v / 255;
    return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  }) as RGB;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
export function contrast(a: string, b: string) {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}
export function mix(a: string, b: string, t: number) {
  const x = toRgb(a), y = toRgb(b);
  return toHex(x.map((v, i) => v + (y[i]! - v) * t) as RGB);
}
/** Oscurece o aclara `color` hasta alcanzar el contraste pedido sobre `bg`. */
export function ensureContrast(color: string, bg: string, min = 4.5) {
  const target = luminance(bg) > 0.18 ? "#000000" : "#ffffff";
  for (let t = 0; t <= 1; t += 0.05) {
    const c = mix(color, target, t);
    if (contrast(c, bg) >= min) return c;
  }
  return target;
}
export const onColor = (bg: string) => (contrast("#ffffff", bg) >= 4.5 ? "#ffffff" : "#111111");
