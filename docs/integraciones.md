# Conectar las integraciones

Todo se conecta desde **Integraciones**, en el panel, con una cuenta de propietario o administrador. Solo Google necesita antes dos variables en el servidor.

## Claude (redacción e investigación)

1. Entra en [platform.claude.com](https://platform.claude.com), añade saldo y crea una clave de API.
2. Pégala en Integraciones, Claude. El panel la comprueba antes de guardarla.
3. Elige el modelo y, en Ajustes, el presupuesto mensual y los artículos diarios.

También puedes poner `ANTHROPIC_API_KEY` en el servidor para todos los espacios de trabajo.

- Claude Opus 5.6, el modelo por defecto, exige que la organización conserve los datos 30 días. Con retención cero, no funcionará.
- La investigación usa la búsqueda web de Claude, que se cobra aparte. Debe estar permitida en tu organización.

## Google (Search Console, Analytics y AdSense)

1. En [Google Cloud](https://console.cloud.google.com), crea un proyecto.
2. En API y servicios, activa **Google Search Console API**, **Google Analytics Data API** y **AdSense Management API**.
3. Configura la pantalla de consentimiento de OAuth. Mientras esté en modo de prueba, añade tu cuenta como usuario de prueba; en ese modo, Google caduca el acceso a los siete días. Publica la aplicación para evitarlo.
4. Crea credenciales, ID de cliente de OAuth, tipo **Aplicación web**. URI de redirección autorizada, exacta:

   ```
   <APP_URL>/api/google/callback
   ```

5. Pon `GOOGLE_CLIENT_ID` y `GOOGLE_CLIENT_SECRET` en el servidor y reinicia o vuelve a desplegar.
6. En Integraciones, pulsa Conectar Google y acepta los permisos.

Permisos que se piden: lectura de AdSense y de Analytics, y Search Console con escritura, necesaria para enviar el sitemap.

Después, en cada web:

- **SEO**: elige la propiedad de Search Console. Tienes que haberla verificado en [Search Console](https://search.google.com/search-console); si usas la etiqueta HTML, pega el código en esa misma pantalla y publica.
- **SEO**: el ID de medición (`G-…`) añade Analytics a la web. El número de propiedad permite leer las sesiones orgánicas.

Los datos se actualizan solos. Search Console suele llevar dos o tres días de retraso.

## AdSense

1. Conecta un dominio propio a la web y publícala.
2. En la pestaña AdSense, escribe tu Publisher ID (`pub-` y 16 cifras). Se generan el código de verificación y `ads.txt`.
3. Repasa la lista de preparación.
4. En [AdSense](https://www.google.com/adsense), añade el sitio y pide la revisión. Eso solo puedes hacerlo tú.
5. En AdSense, Privacidad y mensajes, activa el mensaje para el EEE, Reino Unido y Suiza.
6. Con el sitio aprobado, crea los bloques en AdSense y pega sus ID en la misma pestaña, o activa los anuncios automáticos. Publica los cambios.

Con Google conectado, el estado que devuelve AdSense aparece en el panel. No hagas clic en tus propios anuncios.

## Vercel

1. En [Vercel](https://vercel.com/account/settings/tokens), crea un token limitado al equipo donde irán las webs.
2. Pégalo en Integraciones. Si es de un equipo, añade también su ID (Settings, General, Team ID).

Con él puedes publicar cada web en su propio proyecto y gestionar sus dominios.

## DataForSEO

1. Crea una cuenta en [DataForSEO](https://dataforseo.com) y añade saldo.
2. Copia el usuario y la contraseña **de la API** (API Access). No son los de tu cuenta.
3. Pégalos en Integraciones.

Es de pago por consulta. Si no la usas, exporta un CSV de Google Keyword Planner, Ahrefs o Semrush e impórtalo en Palabras clave.

## Wikimedia Commons

No necesita clave. Solo se ofrecen imágenes con licencia que permite uso comercial, y la autoría se publica con la imagen. Si haces muchas búsquedas, pon un correo o una web de contacto en `WIKIMEDIA_CONTACT`: Wikimedia lo pide a los programas automáticos.

## Si algo falla

| Mensaje | Qué revisar |
|---|---|
| Clave rechazada | Que esté completa, activa y con saldo |
| `redirect_uri_mismatch` | La URI de Google debe coincidir con `APP_URL`, incluido `https` |
| Google pide volver a conectar | La aplicación OAuth sigue en modo de prueba o se retiró el permiso |
| Dominio pendiente | Los registros DNS; pueden tardar unas horas |
| Tareas en cola que no avanzan | Que el cron llame a `/api/cron/tick` o que el worker esté en marcha |
