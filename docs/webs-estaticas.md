# Webs estáticas sin pagar nada

Cada web es una carpeta de `webs/`. Claude escribe los archivos en una conversación y `npm run web` los convierte en HTML. No hacen falta base de datos, servidor ni clave de API.

## Una web

```
webs/<nombre>/
  web.json              nombre, dirección, colores, categorías, titular, imágenes, anuncios
  articulos/<url>.html  cada artículo; el nombre del archivo es su dirección
  paginas/<url>.html    portada (HOME), sobre nosotros (ABOUT), contacto (CONTACT) u otras (CUSTOM)
  imagenes/             fotos originales, declaradas en web.json con autor y licencia
  estatico/             archivos que se copian tal cual, como el JavaScript de una calculadora o un test
```

Las páginas empiezan con sus datos en un comentario `<!--{ … }-->`. `webs/ejemplo` tiene una muestra de cada cosa. Aviso legal, privacidad, cookies, sitemap, robots, RSS y ads.txt se generan solos.

```bash
npm run web -- <nombre> --ver        # borrador en out/<nombre> y vista previa en localhost:4321
npm run web -- <nombre> --publicar   # versión final en publicado/<nombre>
```

Un borrador lleva `noindex`. `--publicar` no escribe nada si queda algún problema: datos del titular, textos legales sin confirmar, enlaces rotos, artículos sin fuentes, demasiado cortos o repetidos, o falta de una página que explique quién hace la web. Los artículos nacen con `"borrador": true` y no salen hasta que alguien los revisa y lo cambia a `false`.

El titular (nombre, NIF, dirección y correo) aparece en el aviso legal y, si este repositorio es público, también en él.

## Publicar gratis en Cloudflare Pages

No se ha probado todavía con una cuenta real. Según su documentación:

1. En Cloudflare, *Workers & Pages*, *Create application*, *Pages*, conecta el repositorio de GitHub.
2. Directorio raíz `publicado/<nombre>`, orden de compilación vacía y directorio de salida la propia raíz.
3. Usa como nombre del proyecto el de `direccion` en `web.json`: la web queda en `https://<proyecto>.pages.dev`.

Cada `git push` que cambie esa carpeta actualiza la web. También se puede arrastrar la carpeta al panel, pero un proyecto creado así no se puede conectar después a GitHub.

Límites del plan gratuito: 500 compilaciones al mes, 20.000 archivos por web y 5 proyectos por repositorio ([límites](https://developers.cloudflare.com/pages/platform/limits/), [monorepos](https://developers.cloudflare.com/pages/configuration/monorepos/)).

## Medir antes de pagar un dominio

- **Search Console** admite la dirección gratuita: crea una propiedad de tipo «prefijo de URL», elige la etiqueta HTML y pega su código en `seo.verificationTag` de `web.json`.
- **Cambiar a un dominio propio después**: se añade al proyecto, se redirige `pages.dev` con una redirección masiva 301 que conserva la ruta ([pasos](https://developers.cloudflare.com/pages/how-to/redirect-to-custom-domain/)), se cambia `direccion` y se usa «Cambio de dirección» en Search Console.

## Anuncios

Google admite como sitio los subdominios de plataformas incluidas en la [Public Suffix List](https://publicsuffix.org/list/), y `pages.dev` está en ella ([ayuda de AdSense](https://support.google.com/adsense/answer/12170421)). Eso permite solicitarlo, no garantiza la aprobación: hay quien cuenta rechazos repetidos con direcciones de este tipo. Solo Google decide.

En `web.json`, `"anuncios": { "editor": "pub-…", "activos": false }` añade la verificación y ads.txt. Con `activos: true` se cargan los anuncios automáticos; antes activa en AdSense el mensaje de consentimiento para el EEE, Reino Unido y Suiza.
