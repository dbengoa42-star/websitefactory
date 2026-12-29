import type { Metadata } from "next";
import { ConnectForm, Disconnect } from "@/components/integration-forms";
import { Notice } from "@/components/notice";
import { Badge, StatusBadge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, PageHeader } from "@/components/ui/card";
import { formatDate } from "@/lib/utils";
import { hasRole, requireSession } from "@/server/auth";
import { env } from "@/server/env";
import { connections } from "@/server/integrations/credentials";
import { redirectUri } from "@/server/integrations/google";

export const metadata: Metadata = { title: "Integraciones" };
const LABELS = { CONNECTED: "Conectado", ERROR: "Error" };
const Ext = ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href} target="_blank" rel="noopener noreferrer" className="text-info hover:underline">{children}</a>;

export default async function Page({ searchParams }: { searchParams: Promise<{ error?: string; connected?: string }> }) {
  const s = await requireSession();
  const q = await searchParams;
  const c = await connections(s.workspace.id);
  const admin = hasRole(s.role, "ADMIN");
  const googleReady = !!(env.googleClientId && env.googleClientSecret);
  const missing = ((c.by.GOOGLE?.meta as { missing?: string[] } | undefined)?.missing ?? []).map((m) => ({ "adsense.readonly": "AdSense", webmasters: "Search Console", "analytics.readonly": "Analytics" })[m] ?? m);
  const State = ({ p }: { p: keyof typeof c.by }) => {
    const x = c.by[p];
    if (!x) return null;
    const hint = (x.meta as { hint?: string }).hint;
    return (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border p-4">
        <div className="min-w-0"><p className="flex items-center gap-2"><StatusBadge status={x.status} labels={LABELS} /><span className="truncate font-medium">{hint}</span></p><p className="mt-1 text-[13px] text-muted-foreground">{x.lastError ?? `Actualizado: ${formatDate(x.updatedAt, true)}`}</p></div>
        {admin && <Disconnect provider={p} />}
      </div>
    );
  };
  return (
    <>
      <PageHeader title="Integraciones" description="Las credenciales se comprueban al guardarlas, se cifran en el servidor y no vuelven a mostrarse." />
      <div className="grid gap-6">
        {q.error && <Notice tone="bad"><p>{q.error.slice(0, 300)}</p></Notice>}
        {q.connected && <Notice tone="good"><p>Cuenta conectada. Elige ahora la propiedad de cada web en su apartado de SEO.</p></Notice>}
        {!admin && <Notice><p>Solo los administradores pueden cambiar las integraciones.</p></Notice>}
        <Card>
          <CardHeader title="Claude" description="Investiga nichos, diseña la estructura y redacta los borradores.">{c.aiFromEnv && <Badge tone="good">Configurado en el servidor</Badge>}</CardHeader>
          <CardBody className="grid gap-4"><State p="ANTHROPIC" />{admin && <ConnectForm provider="ANTHROPIC" fields={[{ name: "apiKey", label: "Clave de API", secret: true }]} />}<p className="text-[13px] text-muted-foreground">Crea la clave en <Ext href="https://platform.claude.com/settings/keys">Claude Console</Ext>. El consumo se factura en tu cuenta de Anthropic; el tope mensual se fija en Ajustes.</p></CardBody>
        </Card>
        <Card>
          <CardHeader title="Google" description="AdSense, Search Console y Analytics con una sola conexión." />
          <CardBody className="grid gap-4">
            <State p="GOOGLE" />
            {missing.length > 0 && <Notice tone="warn"><p>No diste permiso para: {missing.join(", ")}. Vuelve a conectar y marca todas las casillas.</p></Notice>}
            {!googleReady ? <Notice tone="warn"><p>Faltan GOOGLE_CLIENT_ID y GOOGLE_CLIENT_SECRET en el servidor. Los pasos están en docs/integraciones.md. URI de redirección: <code className="break-all">{redirectUri()}</code></p></Notice> : admin && <div><Button asChild variant={c.google ? "outline" : "default"}><a href="/api/google/connect">{c.google ? "Volver a conectar" : "Conectar con Google"}</a></Button></div>}
            <p className="text-[13px] text-muted-foreground">AdSense y Analytics se leen en modo solo lectura. Search Console permite además enviar el sitemap.</p>
          </CardBody>
        </Card>
        <Card>
          <CardHeader title="Vercel" description="Publica cada web en su propio proyecto y gestiona dominios y HTTPS." />
          <CardBody className="grid gap-4"><State p="VERCEL" />{admin && <ConnectForm provider="VERCEL" fields={[{ name: "token", label: "Token de acceso", secret: true }, { name: "teamId", label: "ID del equipo", hint: "Solo si las webs van en un equipo. Empieza por team_.", optional: true }]} />}<p className="text-[13px] text-muted-foreground">Crea el token en <Ext href="https://vercel.com/account/settings/tokens">los ajustes de tu cuenta de Vercel</Ext>.</p></CardBody>
        </Card>
        <Card>
          <CardHeader title="DataForSEO" description="Volumen, CPC, competencia y dificultad reales. Es un servicio de pago." />
          <CardBody className="grid gap-4"><State p="DATAFORSEO" />{admin && <ConnectForm provider="DATAFORSEO" fields={[{ name: "login", label: "Usuario de la API" }, { name: "password", label: "Contraseña de la API", secret: true }]} />}<p className="text-[13px] text-muted-foreground">Las credenciales están en <Ext href="https://app.dataforseo.com/api-access">tu panel de DataForSEO</Ext>. Sin esta conexión puedes importar un CSV de Google Keyword Planner, Ahrefs o Semrush.</p></CardBody>
        </Card>
        <Card>
          <CardHeader title="Pexels" description="Banco de fotografías gratuitas para uso comercial. Es opcional: sin él se busca en Wikimedia Commons, que no necesita clave." />
          <CardBody className="grid gap-4"><State p="PEXELS" />{admin && <ConnectForm provider="PEXELS" fields={[{ name: "apiKey", label: "Clave de Pexels", secret: true }]} />}<p className="text-[13px] text-muted-foreground">La clave es gratuita y se pide en <Ext href="https://www.pexels.com/api/">la página de la API de Pexels</Ext>. Cada foto se publica con el nombre de su autor y un enlace al original.</p></CardBody>
        </Card>
        <Card>
          <CardHeader title="Gemini" description="Genera fotografías con la IA de Google. Es un servicio de pago." />
          <CardBody className="grid gap-4"><State p="GEMINI" />{admin && <ConnectForm provider="GEMINI" fields={[{ name: "apiKey", label: "Clave de Gemini", secret: true }]} />}<p className="text-[13px] text-muted-foreground">Crea la clave en <Ext href="https://aistudio.google.com/apikey">Google AI Studio</Ext>, con la facturación activa. Cada foto cuesta unos 0,07 USD, que cuentan en el tope mensual de Ajustes. En la web se indica que la imagen está hecha con IA.</p></CardBody>
        </Card>
      </div>
    </>
  );
}
