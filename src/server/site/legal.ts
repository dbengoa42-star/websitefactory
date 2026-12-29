import type { Legal } from "@/lib/site-config";

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export type LegalInput = { siteName: string; legal: Legal; ads: boolean; analytics: boolean; googleCmp: boolean; /** false: se contacta por correo, sin formulario ni servidor propio. */ contactForm?: boolean };
type Doc = { title: string; slug: string; html: string };
export type LegalDocs = { PRIVACY: Doc; COOKIES: Doc; LEGAL: Doc };

export const PENDING = "[PENDIENTE]";

/** Punto de partida editable. No es asesoramiento jurídico ni garantiza el cumplimiento. */
export function legalDocs(lang: string, i: LegalInput): LegalDocs {
  const f = (v: string) => (v ? esc(v) : PENDING);
  const name = esc(i.siteName);
  const o = { owner: f(i.legal.ownerName), tax: f(i.legal.taxId), addr: f(i.legal.address), mail: f(i.legal.email) };
  const mail = i.legal.email ? `<a href="mailto:${o.mail}">${o.mail}</a>` : PENDING;
  return lang === "es" ? es(name, o, mail, i) : en(name, o, mail, i);
}

type O = { owner: string; tax: string; addr: string; mail: string };

function es(name: string, o: O, mail: string, i: LegalInput): LegalDocs {
  return {
    LEGAL: {
      title: "Aviso legal", slug: "aviso-legal",
      html: `<h2>Titular de la web</h2><ul><li>Titular: ${o.owner}</li><li>NIF/CIF: ${o.tax}</li><li>Domicilio: ${o.addr}</li><li>Correo electrónico: ${mail}</li></ul>
<h2>Objeto</h2><p>${name} ofrece contenidos informativos. El acceso es gratuito y atribuye la condición de usuario, que implica la aceptación de este aviso.</p>
<h2>Contenidos</h2><p>Los contenidos se elaboran con ayuda de herramientas de inteligencia artificial y pasan por una revisión editorial antes de publicarse. Tienen carácter general y no sustituyen el consejo de un profesional.</p>
<h2>Propiedad intelectual</h2><p>Los textos, el diseño y los logotipos pertenecen al titular o a sus licenciantes. Las imágenes de terceros se publican con la atribución y licencia que se indican junto a ellas.</p>
<h2>Enlaces y publicidad</h2><p>La web puede enlazar a páginas de terceros y mostrar publicidad. El titular no controla esos sitios ni responde de su contenido.</p>
<h2>Legislación aplicable</h2><p>Este aviso se rige por la legislación española, sin perjuicio de los derechos que la normativa reconozca a los consumidores en su lugar de residencia.</p>`,
    },
    PRIVACY: {
      title: "Política de privacidad", slug: "politica-de-privacidad",
      html: `<h2>Responsable</h2><p>${o.owner} (${o.tax}), con domicilio en ${o.addr}. Contacto: ${mail}.</p>
<h2>Qué datos tratamos y para qué</h2><ul><li><strong>${i.contactForm === false ? "Correo electrónico:</strong> tu dirección y lo que nos cuentes si nos escribes" : "Formulario de contacto:</strong> nombre, correo y mensaje"}, para responder a tu consulta. Base jurídica: tu consentimiento.</li><li><strong>Seguridad:</strong> dirección IP de forma transitoria, para prevenir abusos. Base jurídica: interés legítimo.</li>${i.analytics ? "<li><strong>Medición:</strong> datos de uso mediante Google Analytics. Base jurídica: tu consentimiento.</li>" : ""}${i.ads ? "<li><strong>Publicidad:</strong> identificadores y datos de navegación usados por Google y sus socios para mostrar y medir anuncios. Base jurídica: tu consentimiento.</li>" : ""}</ul>
<h2>Destinatarios</h2><p>Los proveedores de alojamiento actúan como encargados del tratamiento.${i.ads || i.analytics ? ` Google Ireland Limited recibe datos si aceptas las cookies correspondientes. Puedes consultar <a href="https://policies.google.com/technologies/partner-sites">cómo utiliza Google los datos de los sitios que usan sus servicios</a>.` : ""} Algunos proveedores pueden tratar datos fuera del Espacio Económico Europeo con las garantías previstas en el RGPD.</p>
<h2>Conservación</h2><p>Los mensajes se conservan el tiempo necesario para atenderlos y, después, durante los plazos legales de responsabilidad.</p>
<h2>Tus derechos</h2><p>Puedes pedir el acceso, la rectificación, la supresión, la limitación, la portabilidad o la oposición al tratamiento, y retirar tu consentimiento en cualquier momento, escribiendo a ${mail}. También puedes reclamar ante la <a href="https://www.aepd.es">Agencia Española de Protección de Datos</a>.</p>`,
    },
    COOKIES: {
      title: "Política de cookies", slug: "politica-de-cookies",
      html: `<h2>Qué son las cookies</h2><p>Son pequeños archivos o datos que una web guarda en tu dispositivo. Aquí incluimos tecnologías similares, como el almacenamiento local.</p>
<h2>Qué utilizamos</h2><table><thead><tr><th>Nombre</th><th>Proveedor</th><th>Finalidad</th><th>Duración</th></tr></thead><tbody><tr><td>awf-consent</td><td>${name}</td><td>Recordar tus preferencias de cookies (técnica)</td><td>6 meses</td></tr>${i.analytics ? "<tr><td>_ga, _ga_*</td><td>Google Analytics</td><td>Medir el uso de la web</td><td>Hasta 2 años</td></tr>" : ""}${i.ads ? "<tr><td>__gads, __gpi, IDE y otras</td><td>Google y sus socios publicitarios</td><td>Mostrar, limitar y medir anuncios</td><td>Hasta 13 meses</td></tr>" : ""}</tbody></table>
<h2>Cómo gestionar tu elección</h2><p>${i.ads || i.analytics ? "Las cookies que no son técnicas solo se activan si las aceptas. Puedes cambiar tu decisión cuando quieras con el enlace «Preferencias de cookies» del pie de página." : "Esta web solo usa almacenamiento técnico, que no requiere consentimiento."} También puedes borrarlas desde la configuración de tu navegador.</p>`,
    },
  };
}

function en(name: string, o: O, mail: string, i: LegalInput): LegalDocs {
  return {
    LEGAL: {
      title: "Legal notice", slug: "legal-notice",
      html: `<h2>Site owner</h2><ul><li>Owner: ${o.owner}</li><li>Tax ID: ${o.tax}</li><li>Address: ${o.addr}</li><li>Email: ${mail}</li></ul>
<h2>Purpose</h2><p>${name} provides informational content free of charge. By using the site you accept this notice.</p>
<h2>Content</h2><p>Content is produced with the help of artificial intelligence tools and goes through editorial review before publication. It is general in nature and does not replace professional advice.</p>
<h2>Intellectual property</h2><p>Text, design and logos belong to the owner or its licensors. Third-party images are published with the attribution and licence shown next to them.</p>
<h2>Links and advertising</h2><p>The site may link to third-party pages and show advertising. The owner does not control those sites and is not responsible for their content.</p>`,
    },
    PRIVACY: {
      title: "Privacy policy", slug: "privacy-policy",
      html: `<h2>Data controller</h2><p>${o.owner} (${o.tax}), ${o.addr}. Contact: ${mail}.</p>
<h2>What we process and why</h2><ul><li><strong>${i.contactForm === false ? "Email:</strong> your address and whatever you tell us if you write" : "Contact form:</strong> name, email and message"}, to answer your enquiry. Legal basis: consent.</li><li><strong>Security:</strong> IP address, transiently, to prevent abuse. Legal basis: legitimate interest.</li>${i.analytics ? "<li><strong>Measurement:</strong> usage data through Google Analytics. Legal basis: consent.</li>" : ""}${i.ads ? "<li><strong>Advertising:</strong> identifiers and browsing data used by Google and its partners to show and measure ads. Legal basis: consent.</li>" : ""}</ul>
<h2>Recipients</h2><p>Hosting providers act as data processors.${i.ads || i.analytics ? ` Google receives data if you accept the corresponding cookies. See <a href="https://policies.google.com/technologies/partner-sites">how Google uses data from sites that use its services</a>.` : ""}</p>
<h2>Retention</h2><p>Messages are kept for as long as needed to handle them and then for the applicable limitation periods.</p>
<h2>Your rights</h2><p>You may request access, rectification, erasure, restriction, portability or object to processing, and withdraw consent at any time, by writing to ${mail}. You may also complain to your data protection authority.</p>`,
    },
    COOKIES: {
      title: "Cookie policy", slug: "cookie-policy",
      html: `<h2>What cookies are</h2><p>Small files or data that a website stores on your device. We include similar technologies such as local storage.</p>
<h2>What we use</h2><table><thead><tr><th>Name</th><th>Provider</th><th>Purpose</th><th>Duration</th></tr></thead><tbody><tr><td>awf-consent</td><td>${name}</td><td>Remember your cookie preferences (strictly necessary)</td><td>6 months</td></tr>${i.analytics ? "<tr><td>_ga, _ga_*</td><td>Google Analytics</td><td>Measure site usage</td><td>Up to 2 years</td></tr>" : ""}${i.ads ? "<tr><td>__gads, __gpi, IDE and others</td><td>Google and its advertising partners</td><td>Show, cap and measure ads</td><td>Up to 13 months</td></tr>" : ""}</tbody></table>
<h2>Managing your choice</h2><p>${i.ads || i.analytics ? "Non-essential cookies are only set if you accept them. You can change your mind at any time through the “Cookie preferences” link in the footer." : "This site only uses strictly necessary storage, which does not require consent."} You can also delete them in your browser settings.</p>`,
    },
  };
}
