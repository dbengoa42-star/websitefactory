import { z } from "zod";
import { compile, evaluate, isKey, type Ast } from "./formula";
import { linkHref } from "./site-config";

/** Secciones con las que se compone una página. Todas comparten forma: cada tipo usa solo algunos campos. */
export const SECTION_TYPES = {
  hero: "Cabecera", text: "Texto", cards: "Tarjetas", prices: "Carta o lista de precios", gallery: "Galería", steps: "Pasos o programa", faq: "Preguntas frecuentes", quotes: "Opiniones",
  contact: "Datos de contacto", cta: "Llamada a la acción", calculator: "Calculadora", table: "Tabla comparativa", directory: "Directorio con buscador", latest: "Últimos artículos", sources: "Fuentes",
} as const;
export type SectionType = keyof typeof SECTION_TYPES;
export const SECTION_KEYS = Object.keys(SECTION_TYPES) as [SectionType, ...SectionType[]];

const t = (n: number) => z.string().trim().max(n).default("");
/** Rutas propias, https, teléfono, correo o ancla de la página. */
export const buttonHref = z.union([linkHref, z.string().trim().max(200).regex(/^(tel:\+?[\d ().-]{3,30}|mailto:[^\s<>"]+@[^\s<>"]+|#[\w-]+)$/, "Usa una ruta que empiece por /, una URL, tel: o mailto:")]);
export const imageRef = z.object({ id: z.string().regex(/^[\w-]{1,64}$/), alt: t(200) });
export type ImageRef = z.infer<typeof imageRef>;

const num = z.number().refine(Number.isFinite, "Escribe un número");
export const calcSchema = z.object({
  inputs: z.array(z.object({ key: z.string(), label: z.string().trim().min(1, "Ponle nombre a cada dato").max(80), unit: t(20), value: num, min: num.nullable().default(null), max: num.nullable().default(null), options: z.array(z.object({ label: z.string().trim().min(1).max(80), value: num })).max(30).default([]) })).min(1, "Añade al menos un dato").max(12),
  outputs: z.array(z.object({ key: z.string(), label: z.string().trim().min(1, "Ponle nombre a cada resultado").max(80), unit: t(20), decimals: z.number().int().min(0).max(6).default(2), formula: z.string().trim().min(1, "Falta una fórmula").max(500) })).min(1, "Añade al menos un resultado").max(10),
  /** Casos resueltos aparte para comprobar la fórmula: valores de los datos, en orden, y primer resultado esperado. */
  examples: z.array(z.object({ values: z.array(num).max(12), expected: num })).max(6).default([]),
});
export type Calc = z.infer<typeof calcSchema>;

export const sectionSchema = z.object({
  type: z.enum(SECTION_KEYS),
  title: t(200), text: t(1500), html: z.string().max(100_000).default(""), image: imageRef.nullable().default(null),
  buttons: z.array(z.object({ label: z.string().trim().min(1, "Falta el texto de un botón").max(60), href: buttonHref })).max(3).default([]),
  items: z.array(z.object({ title: t(200), text: t(1500), price: t(60), tag: t(80), href: z.union([z.literal(""), buttonHref]).default(""), image: imageRef.nullable().default(null), values: z.array(t(200)).max(8).default([]) })).max(200).default([]),
  columns: z.array(z.object({ label: z.string().trim().min(1, "Ponle nombre a cada columna").max(60), unit: t(20) })).max(8).default([]),
  calc: calcSchema.nullable().default(null),
});
export type Section = z.infer<typeof sectionSchema>;
export type SectionItem = Section["items"][number];
export const sectionsSchema = z.array(sectionSchema).max(40);
export const newSection = (type: SectionType): Section => sectionSchema.parse({ type, calc: type === "calculator" ? { inputs: [{ key: "a", label: "Dato", value: 1 }], outputs: [{ key: "resultado", label: "Resultado", formula: "a * 2" }] } : null });
export const newItem = (): SectionItem => sectionSchema.shape.items.unwrap().element.parse({});

/** Datos del negocio o proyecto. Los escribe siempre una persona. */
export const businessSchema = z.object({
  description: t(4000), phone: z.string().trim().max(30).regex(/^[+\d ().-]*$/, "El teléfono solo admite números").default(""), whatsapp: z.string().trim().max(30).regex(/^[+\d ().-]*$/, "El WhatsApp solo admite números").default(""),
  email: z.union([z.literal(""), z.email("Email no válido")]).default(""), address: t(250), hours: t(500), bookingUrl: z.union([z.literal(""), z.url({ protocol: /^https$/, error: "El enlace de reservas debe empezar por https://" })]).default(""),
  social: z.array(z.url({ protocol: /^https$/, error: "Las redes deben ser enlaces https" })).max(8).default([]),
});
export type Business = z.infer<typeof businessSchema>;
export const telHref = (p: string) => `tel:${p.replace(/[^+\d]/g, "")}`;
export const waHref = (p: string) => `https://wa.me/${p.replace(/\D/g, "")}`;

export type CompiledCalc = Omit<Calc, "outputs" | "examples"> & { outputs: { key: string; label: string; unit: string; decimals: number; ast: Ast }[] };
export function compileCalc(c: Calc): CompiledCalc {
  const vars: string[] = [];
  const add = (k: string) => { if (!isKey(k)) throw new Error(`«${k}» no sirve como clave: usa minúsculas, números y guion bajo`); if (vars.includes(k)) throw new Error(`La clave «${k}» está repetida`); vars.push(k); };
  for (const i of c.inputs) add(i.key);
  const outputs = c.outputs.map(({ formula, ...o }) => {
    let ast: Ast;
    try { ast = compile(formula, vars); } catch (e) { throw new Error(`${o.label}: ${(e as Error).message}`); }
    add(o.key); // un resultado puede usar los anteriores
    return { ...o, ast };
  });
  return { inputs: c.inputs, outputs };
}
export function runCalc(c: CompiledCalc, values: number[]): number[] {
  const v: Record<string, number> = Object.fromEntries(c.inputs.map((x, i) => [x.key, values[i] ?? x.value]));
  return c.outputs.map((o) => (v[o.key] = evaluate(o.ast, v)));
}

const PLACEHOLDER = /\[(PENDIENTE|TODO|COMPLETAR)[^\]]*\]|lorem ipsum/i;
/** Motivos por los que una página no se puede dar por revisada. */
export function sectionProblems(sections: Section[]): string[] {
  const out: string[] = [];
  sections.forEach((s, i) => {
    const at = `Sección ${i + 1} (${SECTION_TYPES[s.type].toLowerCase()})`;
    if (PLACEHOLDER.test(JSON.stringify({ ...s, image: null }))) out.push(`${at}: quedan textos por completar.`);
    if (s.type === "calculator") {
      if (!s.calc) return void out.push(`${at}: falta la calculadora.`);
      try {
        const c = compileCalc(s.calc);
        if (!runCalc(c, []).every(Number.isFinite)) out.push(`${at}: con los valores iniciales no da un resultado válido.`);
        s.calc.examples.forEach((e, k) => {
          const got = runCalc(c, e.values)[0]!;
          if (!(Math.abs(got - e.expected) <= Math.max(0.01, Math.abs(e.expected) * 0.005))) out.push(`${at}: el ejemplo ${k + 1} debería dar ${e.expected} y la fórmula da ${Number.isFinite(got) ? Math.round(got * 1e4) / 1e4 : "un valor no válido"}.`);
        });
      } catch (e) { out.push(`${at}: ${(e as Error).message}.`); }
    }
    if ((s.type === "table" || s.type === "directory") && !s.items.length) out.push(`${at}: la lista está vacía.`);
    if (s.type === "quotes" && s.items.some((x) => !x.title || !x.text)) out.push(`${at}: cada opinión necesita texto y autor.`);
    if (["cards", "prices", "steps", "faq", "table", "directory"].includes(s.type) && s.items.some((x) => !x.title)) out.push(`${at}: hay elementos sin nombre.`);
  });
  return out;
}

/** Cambia o elimina las imágenes citadas en las secciones. */
export const mapImages = (list: Section[], f: (i: ImageRef) => ImageRef | null): Section[] => list.map((s) => ({ ...s, image: s.image && f(s.image), items: s.items.map((x) => ({ ...x, image: x.image && f(x.image) })) }));
export const sectionWords = (list: Section[]) => list.map((s) => [s.title, s.text, s.html, ...s.items.flatMap((x) => [x.title, x.text, x.tag, ...x.values])].join(" ")).join(" ");
