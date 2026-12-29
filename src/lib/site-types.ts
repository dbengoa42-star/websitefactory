/**
 * Tipos de web. Los de contenido viven de sus artículos y siguen el proceso editorial;
 * el resto se construye con páginas por secciones, y los artículos y anuncios son opcionales.
 */
export type SiteType = {
  label: string;
  group: "Negocios" | "Personas y proyectos" | "Contenido" | "Herramientas y listados";
  help: string;
  /** La web se sostiene con artículos: hacen falta para publicarla. */
  editorial?: boolean;
  /** Pide datos de contacto, horario, etc. al crearla. */
  business?: boolean;
  ads?: boolean;
  /** Orientación para la IA al decidir las páginas. */
  plan?: string;
  /** Tipo de schema.org de la organización. */
  schema?: string;
};

export const SITE_TYPES = {
  negocio: { label: "Negocio o servicios", group: "Negocios", business: true, schema: "LocalBusiness", help: "Talleres, clínicas, reformas, asesorías, peluquerías…", plan: "Portada que diga qué se hace, dónde y cómo contactar; una página de servicios; preguntas frecuentes si ayudan a decidir. Una página propia por servicio solo si la descripción da para ello." },
  restaurante: { label: "Restaurante, bar o cafetería", group: "Negocios", business: true, schema: "Restaurant", help: "Carta, horario, reservas y cómo llegar", plan: "Portada con el tipo de cocina y la reserva; una página de carta con la sección `prices`, agrupada por platos; una página del local si hay algo que contar." },
  tienda: { label: "Catálogo de productos", group: "Negocios", business: true, schema: "Store", help: "Escaparate con precios y pedido por WhatsApp, teléfono o enlace. Sin carrito ni pago en la web", plan: "Portada con las familias de producto; una página de catálogo con la sección `directory` o `cards`; una página que explique cómo pedir, entregas y devoluciones solo con lo que haya dicho el dueño." },
  landing: { label: "Página de un producto o servicio", group: "Negocios", business: true, schema: "Organization", help: "Una sola página pensada para conseguir contactos", plan: "Todo en la portada: propuesta clara, beneficios, cómo funciona, precios si se conocen, preguntas y llamada a la acción. Sin más páginas salvo que sean imprescindibles." },
  alojamiento: { label: "Alojamiento turístico", group: "Negocios", business: true, schema: "LodgingBusiness", help: "Casas rurales, apartamentos, hostales", plan: "Portada; habitaciones o espacios con lo que incluye cada uno; entorno y cómo llegar; condiciones de la estancia. La reserva se hace por el enlace, teléfono o WhatsApp indicado." },
  portafolio: { label: "Portafolio o marca personal", group: "Personas y proyectos", business: true, schema: "Person", help: "Profesionales, artistas, fotógrafos, currículum", plan: "Portada que diga quién es y qué hace; una página de trabajos con la sección `cards` o `gallery`; servicios si los ofrece." },
  evento: { label: "Evento", group: "Personas y proyectos", business: true, schema: "Organization", help: "Bodas, congresos, talleres, fiestas", plan: "Portada con fecha y lugar; programa con la sección `steps`, usando la hora como título; cómo llegar y alojarse; preguntas prácticas." },
  asociacion: { label: "Asociación, club o causa", group: "Personas y proyectos", business: true, schema: "Organization", help: "ONG, clubes, comunidades, colegios", plan: "Portada con la misión; qué hacemos; cómo participar o colaborar; actividades si se conocen." },
  otra: { label: "Otra cosa", group: "Personas y proyectos", business: true, schema: "Organization", help: "Descríbela y la IA propone las páginas", plan: "Deduce de la descripción qué necesita quien visita la web y propone solo las páginas que lo resuelvan." },
  blog: { label: "Blog temático", group: "Contenido", editorial: true, ads: true, help: "Artículos sobre un tema" },
  guias: { label: "Guías y tutoriales", group: "Contenido", editorial: true, ads: true, help: "Explicaciones paso a paso" },
  revista: { label: "Revista digital", group: "Contenido", editorial: true, ads: true, help: "Varios temas y secciones" },
  comparativas: { label: "Análisis y comparativas en artículos", group: "Contenido", editorial: true, ads: true, help: "Artículos que ayudan a elegir" },
  local: { label: "Información local", group: "Contenido", editorial: true, ads: true, help: "Artículos sobre una ciudad o comarca" },
  herramientas: { label: "Calculadoras y herramientas", group: "Herramientas y listados", ads: true, help: "Calculadoras que funcionan en la propia web", plan: "De 3 a 5 páginas de tipo `calculator`, cada una resolviendo un cálculo distinto que la gente busque de verdad, y una portada con la sección `cards` que las enlace a todas." },
  comparador: { label: "Comparador", group: "Herramientas y listados", ads: true, help: "Tablas para ordenar, filtrar y comparar opciones", plan: "Una o dos páginas de tipo `table` con las opciones reales que se comparan, una página que explique los criterios para elegir y una portada que lleve a ellas." },
  directorio: { label: "Directorio", group: "Herramientas y listados", ads: true, help: "Listas de sitios, empresas o recursos con buscador", plan: "De 1 a 3 páginas de tipo `directory`, divididas por zona o por clase, y una portada que lleve a ellas." },
} as const satisfies Record<string, SiteType>;

export type SiteTypeKey = keyof typeof SITE_TYPES;
/** Un tipo desconocido (copias antiguas) se trata como un blog. */
export const siteType = (k: string): SiteType => (SITE_TYPES as Record<string, SiteType>)[k] ?? SITE_TYPES.blog;
export const SITE_TYPE_GROUPS = [...new Set(Object.values(SITE_TYPES).map((t) => t.group))];
