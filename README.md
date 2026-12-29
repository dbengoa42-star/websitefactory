# AI Website Factory

Aplicación para crear, publicar y gestionar muchas webs de contenido con SEO y Google AdSense. Investiga el nicho, propone la estructura, redacta los artículos con Claude, deja que los revises y publica cada web con sus anuncios, textos legales y consentimiento.

Dos cosas que conviene saber desde el principio:

- **No garantiza la aprobación de AdSense ni el cumplimiento legal.** Comprueba lo que se puede comprobar. La decisión es de Google y los textos legales debe revisarlos una persona.
- **No inventa datos.** Sin credenciales, el panel muestra «Sin datos» o «Pendiente». Las estimaciones de la IA se marcan como estimaciones.

## Webs estáticas, sin servidor ni claves

Para escribir webs directamente con Claude y publicarlas en un alojamiento gratuito no hace falta nada de lo que sigue. Consulta [docs/webs-estaticas.md](docs/webs-estaticas.md).

## Arrancar en local

Necesitas Node 22.18 o posterior y PostgreSQL 15 o posterior.

```bash
npm install
cp .env.example .env
```

Rellena en `.env` la conexión a la base de datos (`DATABASE_URL`) y genera la clave de cifrado:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

Pégala en `ENCRYPTION_KEY`. Después:

```bash
npm run db:deploy   # crea las tablas
npm run dev         # http://localhost:3000
```

La primera cuenta que se registra es la propietaria. El registro queda cerrado a partir de ahí y el resto entra con invitación, desde Ajustes. Para abrirlo a cualquiera, usa `ALLOW_SIGNUP=true`.

Lo mínimo para generar una web es conectar Claude en **Integraciones**. Las webs publicadas se ven en `http://<web>.localhost:3000`.

## Conectar las APIs

Los pasos de cada servicio están en [docs/integraciones.md](docs/integraciones.md).

| Servicio | Para qué | Sin él |
|---|---|---|
| Claude | Investigar, planificar y redactar | No se genera contenido; puedes escribirlo a mano |
| Google (OAuth) | Search Console, Analytics y AdSense | Sin tráfico ni ingresos en el panel |
| Vercel | Publicar cada web en su propio proyecto y conectar dominios | Las webs se sirven desde esta aplicación |
| DataForSEO | Volumen, CPC y dificultad reales | Importa un CSV o se queda en «Pendiente» |
| Wikimedia Commons | Fotos con licencia libre | Funciona sin clave |
| Pexels | Más fotos gratuitas para uso comercial | Se busca solo en Wikimedia Commons |
| Gemini | Generar fotografías con IA (de pago) | Se usan fotos libres o ilustraciones |

Las claves que se introducen en el panel se cifran con AES-256-GCM en la base de datos. Nunca llegan al navegador.

## Cómo se trabaja

1. **Investigación** (opcional): propone nichos a partir de tus intereses, o compara los tuyos, y los puntúa con los mismos cinco criterios. El que elijas se puede investigar a fondo antes de crear nada.
2. **Crear web**: nombre, nicho, idioma, país, público, estilo y objetivo.
3. **Proceso automático** de 12 pasos. Cada paso está pendiente, en proceso, completado, con error o a la espera de revisión. Se puede pausar, reanudar y reintentar.
4. **Revisión**: el proceso se detiene hasta que apruebes los artículos y confirmes los textos legales.
5. **Publicación**: cuando no queda nada pendiente, la web se publica sola. Cada publicación guarda una versión y se puede volver a una anterior.

Los artículos programados se publican a su hora solo si están aprobados.

### Cómo se puntúan los nichos

La puntuación de 0 a 100 suma interés (30 %), facilidad (25 %), publicidad (20 %), recorrido (15 %) y seguridad (10 %). La IA valora cada criterio de 1 a 5 y explica en qué se basa: es una estimación. Con DataForSEO conectado, si hay datos de todos los nichos, el volumen y la dificultad sustituyen a la valoración de la IA y el CPC cuenta la mitad en publicidad. No es una previsión de ingresos.

### Imágenes

Cada artículo nuevo lleva portada y hasta dos fotos en el texto. En los ajustes de cada web se elige de dónde salen:

- **Fotos reales de uso libre**, por defecto: Pexels si está conectado y, si no, Wikimedia Commons. La web muestra el autor y enlaza al original.
- **Fotos generadas con IA**: usa Gemini. La web indica al pie que la imagen está hecha con IA. Cada foto cuesta unos 0,07 USD y cuenta en el tope mensual.
- **Ilustraciones abstractas**, solo en la portada.

Si no aparece ninguna foto adecuada, la portada es una ilustración y el artículo sigue adelante. Revisa las fotos junto con el texto: la búsqueda es automática y puede elegir una que no encaje.

## Desplegar en Vercel

1. Crea una base de datos PostgreSQL (Neon, Supabase u otra). Si te dan una dirección con *pooler* y otra directa, usa la primera en `DATABASE_URL` y la segunda en `DIRECT_DATABASE_URL`.
2. Importa el repositorio en Vercel. `vercel.json` ya aplica las migraciones en cada despliegue y programa las tareas.
3. Añade estas variables al entorno **Production**:

   | Variable | Valor |
   |---|---|
   | `DATABASE_URL` | Conexión a PostgreSQL |
   | `ENCRYPTION_KEY` | Una clave nueva, distinta de la local. Guárdala también fuera de Vercel |
   | `APP_URL` | `https://panel.tudominio.com` |
   | `SITES_BASE_DOMAIN` | `webs.tudominio.com` |
   | `CRON_SECRET` | Un texto aleatorio largo |

4. Para las imágenes, crea un almacén de Vercel Blob y enlázalo al proyecto: añade `BLOB_READ_WRITE_TOKEN`. Sin él se guardan en PostgreSQL, que sirve para empezar.
5. Añade al proyecto el dominio del panel y `*.webs.tudominio.com`. Vercel exige usar sus servidores de nombres para los dominios comodín.
6. Despliega, abre `/register` y crea la cuenta propietaria **enseguida**: hasta entonces puede hacerlo cualquiera que conozca la dirección.

No compartas la base de datos de producción con los despliegues de vista previa, porque también aplican las migraciones.

**Plan de Vercel.** El plan Hobby solo permite un cron al día y rechaza el despliegue con la programación por minuto de `vercel.json`. Además, no admite uso comercial, y una web con anuncios lo es. Usa Pro. Para una prueba en Hobby, cambia `schedule` a `0 6 * * *` y llama a `/api/cron/tick` cada minuto desde un servicio externo con la cabecera `Authorization: Bearer <CRON_SECRET>`.

### Dominios

Cada web se aloja de una de estas dos formas, que se elige en su pestaña Publicación:

- **En su propio proyecto de Vercel.** Conecta Vercel en Integraciones y añade el dominio en Publicación. El panel crea el proyecto, sube los archivos y muestra los registros DNS.
- **En esta plataforma, con el panel en Vercel.** Copia el ID del proyecto del panel (Settings, General) en `PLATFORM_VERCEL_PROJECT_ID` y conecta Vercel en Integraciones con un token que tenga acceso a ese proyecto.

Si alojas el panel en tu servidor, usa `PLATFORM_IP` como se explica abajo. HTTPS se emite solo cuando el DNS apunta bien. AdSense pide un dominio que controles: los subdominios de prueba no sirven para solicitar la revisión.

## Desplegar en tu propio servidor

```bash
npm ci
npm run db:deploy
npm run build
npm start          # servidor web, puerto 3000
npm run worker     # proceso aparte para las tareas
```

Usa las mismas variables que en Vercel, con `JOBS_INLINE=false` y `PLATFORM_IP` con la IP pública. Mantén los dos procesos vivos con systemd o similar. Con [Caddy](https://caddyserver.com/docs/automatic-https#on-demand-tls) delante, los certificados se piden solos, y solo para dominios que existen en el panel:

```caddyfile
{
  on_demand_tls {
    ask http://localhost:3000/api/public/tls-check
  }
}

https:// {
  tls {
    on_demand
  }
  reverse_proxy localhost:3000
}
```

`GET /api/health` responde 200 si la aplicación llega a la base de datos.

## Copias de seguridad

El panel crea una copia diaria de cada web y guarda las siete últimas en la misma base de datos. Puedes descargarlas y restaurarlas. **No sustituyen a la copia de PostgreSQL**: activa también la de tu proveedor. Guarda `ENCRYPTION_KEY` aparte; sin ella hay que volver a conectar las integraciones.

## Pruebas

```bash
npm run typecheck

# Usa una base de datos vacía aparte: las pruebas la borran. Su nombre debe contener «test».
export TEST_DATABASE_URL=postgresql://postgres:postgres@localhost:5432/awf_test
npm test

npx playwright install chromium
npm run test:e2e
```

Las pruebas no gastan créditos: unos dobles ocupan el lugar de Claude y de los servicios de fotos, solo en `tests/`. Por eso comprueban el recorrido completo de la aplicación, pero no la calidad de los textos ni las respuestas reales de Claude, Google, Vercel, DataForSEO, Wikimedia, Pexels o Gemini.

## Arquitectura

Next.js (App Router), React, TypeScript, Tailwind con componentes al estilo de shadcn/ui, PostgreSQL y Prisma.

| Carpeta | Contenido |
|---|---|
| `src/app` | Pantallas y rutas |
| `src/actions` | Operaciones del panel, con permisos y validación |
| `src/server/ai` | Proveedor de IA. Para añadir otro, implementa `AIProvider` en `provider.ts` |
| `src/server/integrations` | Google, Vercel, DataForSEO, Commons, Pexels y Gemini |
| `src/server/jobs` | Cola de tareas en PostgreSQL, con reintentos |
| `src/server/render` | Convierte los datos de una web en archivos estáticos |
| `src/server/site` | Artículos, proceso de creación, publicación, copias, SEO Score |
| `src/proxy.ts` | Decide por dominio si responde el panel o una web publicada |

- Las webs publicadas son HTML estático, sin React.
- Publicar crea una versión que no cambia después. Volver atrás es activar una anterior.
- El gasto de IA tiene un presupuesto mensual y un máximo de artículos al día, en Ajustes. El coste es una estimación con las tarifas públicas; la factura es la de Anthropic.

## Límites de esta versión

- El consentimiento propio no está certificado por Google. En el EEE, Reino Unido y Suiza usa el mensaje de Google, que es la opción por defecto.
- Google no ofrece una API para pedir la indexación de páginas normales. Se envía el sitemap y se consulta el estado.
- El SEO Score mide buenas prácticas, no predice posiciones.
- No hay cobro a clientes ni envío de correos: las invitaciones se comparten con un enlace.
