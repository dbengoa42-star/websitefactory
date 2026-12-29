import { COUNTRIES, LANGUAGES, SITE_TYPES, VISUAL_STYLES, type Language } from "@/lib/options";

type SiteInfo = { name: string; niche: string; language: string; country: string; audience: string; siteType: string; visualStyle: string; monetizationGoal: string };

const lang = (l: string) => LANGUAGES[l as Language] ?? l;
const country = (c: string) => COUNTRIES[c]?.label ?? c;
const today = () => new Date().toISOString().slice(0, 10);

export function siteContext(s: SiteInfo) {
  return [
    `<web>`,
    `Nombre: ${s.name}`,
    `Nicho: ${s.niche}`,
    `Idioma de publicación: ${lang(s.language)}`,
    `País objetivo: ${country(s.country)}`,
    `Público: ${s.audience || "sin especificar"}`,
    `Tipo de web: ${SITE_TYPES[s.siteType as keyof typeof SITE_TYPES] ?? s.siteType}`,
    `Estilo visual: ${VISUAL_STYLES[s.visualStyle as keyof typeof VISUAL_STYLES] ?? s.visualStyle}`,
    s.monetizationGoal && `Objetivo de monetización: ${s.monetizationGoal}`,
    `</web>`,
  ].filter(Boolean).join("\n");
}

const HTML_RULES = `El HTML solo puede usar h2, h3, p, ul, ol, li, strong, em, blockquote, table, thead, tbody, tr, th, td y a. Sin h1, estilos, clases, scripts ni imágenes.`;

export const RESEARCH_SYSTEM = `Eres analista SEO y de medios digitales. Investigas un nicho con búsquedas web reales antes de recomendar nada.
Separa siempre lo que has visto en las fuentes de lo que deduces. No des volúmenes de búsqueda, CPC, dificultad ni ingresos: no tienes acceso a esos datos y el usuario decidirá dinero con tu informe. Si una fuente publica una cifra relevante, cítala con su origen.`;

export const nicheResearchPrompt = (n: { niche: string; language: string; country: string; audience?: string }) => `Investiga el nicho "${n.niche}" para una web en ${lang(n.language)} dirigida a ${country(n.country)}${n.audience ? ` y a este público: ${n.audience}` : ""}. Hoy es ${today()}.

Averigua quién ocupa ya los resultados, qué formatos usan, qué preguntas se hace la gente, qué está mal resuelto o anticuado, qué subnichos hay, si hay estacionalidad y si el tema tiene riesgos con las políticas de editores de AdSense o es sensible (salud, dinero, legal). Termina con unas notas de trabajo completas.`;

export const nicheReportPrompt = (n: { niche: string; language: string; country: string }, notes: string, sources: { title: string; url: string }[]) => `Convierte estas notas en un informe estructurado sobre "${n.niche}" (${lang(n.language)}, ${country(n.country)}).

Incluye de 4 a 7 subnichos, de 4 a 6 clusters con 6 a 10 palabras clave cada uno y 2 a 4 ideas de artículo por cluster. Escribe las palabras clave y los títulos en ${lang(n.language)}, como los buscaría una persona. El resto del informe, en español. En competidores usa solo URLs de la lista de fuentes.

<notas>
${notes}
</notas>
<fuentes>
${sources.map((s) => `${s.title} — ${s.url}`).join("\n")}
</fuentes>`;

type StudyInfo = { interests: string; candidates: string[]; language: string; country: string; avoidSensitive: boolean };
const studyScope = (n: StudyInfo) => n.candidates.length
  ? `Compara exactamente estos nichos, sin añadir ni quitar ninguno:\n${n.candidates.map((c) => `- ${c}`).join("\n")}`
  : `Propón 6 nichos distintos entre sí${n.interests ? ` a partir de estos intereses, conocimientos o ideas: ${n.interests}` : ", de temas variados"}. Que sean concretos: "huertos en balcones pequeños" sirve; "jardinería" no.${n.avoidSensitive ? " Descarta los temas de salud, dinero, legales, apuestas, adultos y cualquier otro que Google trate como sensible o restrinja en AdSense." : ""}`;

export const nicheStudyResearchPrompt = (n: StudyInfo) => `Estudia nichos potenciales para una web de contenido en ${lang(n.language)} dirigida a ${country(n.country)}, financiada con publicidad. Hoy es ${today()}.

${studyScope(n)}
${n.candidates.length && n.interests ? `Contexto de quien la va a crear: ${n.interests}\n` : ""}
Para cada nicho comprueba con búsquedas quién ocupa los resultados (medios grandes, tiendas, foros o webs pequeñas), qué señales de interés hay (comunidades activas, preguntas repetidas, noticias recientes), qué está mal cubierto, si depende de una temporada y qué riesgos tiene con las políticas de editores de AdSense. Reparte las búsquedas entre todos los nichos. Termina con notas de trabajo por nicho, con lo visto y dónde.`;

export const nicheStudyReportPrompt = (n: StudyInfo, notes: string, sources: { title: string; url: string }[]) => `Convierte estas notas en una comparación de nichos para una web en ${lang(n.language)}, ${country(n.country)}.

${studyScope(n)}

Puntúa de 1 a 5 con el mismo criterio en todos los nichos y usa la escala entera: si todos quedan igual, la comparación no sirve. Cada motivo, en una o dos frases, debe decir en qué te basas; si las notas no dan base suficiente, dilo y puntúa 3. Escribe búsquedas y títulos en ${lang(n.language)} y el resto en español. En competidores usa solo URLs de la lista de fuentes.

<notas>
${notes}
</notas>
<fuentes>
${sources.map((s) => `${s.title} — ${s.url}`).join("\n")}
</fuentes>`;

export const DESIGN_SYSTEM = `Eres director de arte y arquitecto de información de medios digitales. Diseñas identidades propias del tema, legibles y sobrias, y evitas los recursos genéricos (degradados morados, nombres con "hub" o "360").`;

export const blueprintPrompt = (s: SiteInfo, research?: string) => `Define la identidad y la estructura de esta web.

${siteContext(s)}
${research ? `\n<investigacion>\n${research}\n</investigacion>\n` : ""}
La paleta debe nacer del tema y del estilo visual pedido, con fondo claro y texto oscuro muy legible. Elige categorías que un lector entienda sin explicación y que admitan muchos artículos sin solaparse. Escribe nombre, lema, descripción y categorías en ${lang(s.language)}.`;

export const pagesPrompt = (s: SiteInfo, categories: string[]) => `Escribe los textos fijos de esta web en ${lang(s.language)}.

${siteContext(s)}
Categorías: ${categories.join(", ")}

Es una web nueva: no inventes personas, trayectoria, premios, cifras ni experiencia. En "sobre nosotros" explica qué cubre la web, para quién, cómo se elaboran y revisan los contenidos (con ayuda de inteligencia artificial y revisión editorial humana antes de publicar) y que se financia con publicidad. ${HTML_RULES}`;

export const planPrompt = (s: SiteInfo, count: number, categories: string[], keywords: string[], existing: string[]) => `Propón ${count} artículos para el calendario editorial de esta web, en orden de publicación.

${siteContext(s)}
Categorías: ${categories.join(", ")}

<palabras_clave>
${keywords.join("\n") || "Sin palabras clave guardadas: propón las tuyas a partir del nicho."}
</palabras_clave>
<articulos_existentes>
${existing.join("\n") || "Ninguno"}
</articulos_existentes>

Cada artículo debe resolver una necesidad distinta y no pisar a ninguno existente: si dos ideas compiten por la misma búsqueda, quédate con una. Empieza por los artículos de base a los que enlazarán los demás. En el encargo indica qué información concreta aportará que no se encuentre fácilmente reunida en otro sitio.`;

export const ARTICLE_RESEARCH_SYSTEM = `Eres documentalista de una redacción. Reúnes hechos verificables en fuentes fiables: organismos oficiales, fabricantes, publicaciones científicas y medios especializados. Contrasta los datos importantes en más de una fuente y señala las discrepancias y lo que no hayas podido confirmar.`;

export const articleResearchPrompt = (s: SiteInfo, a: { title: string; primaryKeyword: string; brief: string }) => `Documenta este artículo. Hoy es ${today()}.

${siteContext(s)}
Título provisional: ${a.title}
Búsqueda principal: ${a.primaryKeyword}
Encargo: ${a.brief || "Resolver la búsqueda principal de forma completa."}

Entrega notas con hechos concretos (cifras, fechas, nombres, procedimientos) y la fuente de cada uno.`;

export const ARTICLE_SYSTEM = `Eres redactor de un medio especializado. Escribes para resolver la duda del lector, no para rellenar.

- Responde a la pregunta principal en el primer párrafo y desarrolla después.
- Usa solo hechos que estén en las notas o que sean de conocimiento general indiscutible. Si algo no está confirmado, dilo. No inventes cifras, citas, precios, estudios ni experiencias propias ("hemos probado").
- Aporta algo útil que no se limite a resumir: criterios de decisión, un orden de pasos, errores habituales, una comparación.
- Frases claras y lenguaje natural del país. Sin introducciones de relleno, sin repetir la palabra clave a la fuerza y sin cerrar con un resumen vacío.
- Longitud: la que pida el tema, normalmente entre 900 y 1.600 palabras.
- Estructura con h2 y h3 descriptivos. Incluye una tabla comparativa solo si hay al menos dos opciones que comparar con datos.
- Enlaces: a otros artículos de la web únicamente con las rutas de la lista, y a fuentes externas únicamente con las URLs de la lista. Enlaza donde ayude al lector, con un texto que describa el destino.
- Las preguntas frecuentes (3 a 5) deben añadir información, no repetir el artículo.
- ${HTML_RULES}`;

export const articlePrompt = (s: SiteInfo, a: { title: string; primaryKeyword: string; secondaryKeywords: string[]; brief: string }, notes: string, sources: { title: string; url: string }[], internal: { title: string; path: string }[], current?: string) => `Escribe ${current ? "una versión actualizada de este artículo" : "el artículo"} en ${lang(s.language)}. Hoy es ${today()}.

${siteContext(s)}
Título provisional: ${a.title}
Palabra clave principal: ${a.primaryKeyword}
Secundarias: ${a.secondaryKeywords.join(", ") || "—"}
Encargo: ${a.brief || "Resolver la búsqueda principal."}

<notas>
${notes}
</notas>
<fuentes>
${sources.map((x) => `${x.title} — ${x.url}`).join("\n") || "Ninguna"}
</fuentes>
<articulos_de_la_web>
${internal.map((x) => `${x.path} — ${x.title}`).join("\n") || "Ninguno todavía"}
</articulos_de_la_web>${current ? `\n<version_actual>\n${current}\n</version_actual>\nConserva lo que siga siendo correcto, corrige lo desfasado y amplía lo que falte.` : ""}`;

export const REVIEW_SYSTEM = `Eres editor jefe y verificador de datos. Revisas un borrador antes de que lo lea la persona que decide si se publica. Señala solo problemas reales: afirmaciones que las notas no respaldan, errores, contradicciones, consejos arriesgados, relleno, repeticiones y partes que no responden al título.
Gravedad alta: dato falso, sin respaldo o que pueda perjudicar al lector. Media: carencia que conviene corregir. Baja: mejora de estilo. Si el texto está bien, devuelve la lista vacía. Escribe en español.`;

export const reviewPrompt = (title: string, html: string, notes: string) => `Revisa este borrador titulado "${title}".

<borrador>
${html}
</borrador>
<notas_de_documentacion>
${notes || "No hay notas: el texto se escribió o se modificó a mano. Señala las afirmaciones que convendría verificar."}
</notas_de_documentacion>`;

export const translatePrompt = (html: string, language: string) => `Traduce este texto legal a ${lang(language)}. Conserva exactamente las etiquetas HTML, los enlaces, los nombres propios y los datos identificativos.

${html}`;
