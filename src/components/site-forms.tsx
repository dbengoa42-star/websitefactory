"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { inspectUrl, launchWorkflow, sendSitemap, syncMetrics } from "@/actions/publishing";
import { addRedirect, deleteRedirect, deleteSite, saveLegal, saveSeo, setSiteOnline, updateBasics } from "@/actions/sites";
import { COUNTRIES, IMAGE_MODES } from "@/lib/options";
import type { Legal, SeoConfig } from "@/lib/site-config";
import { formatDate } from "@/lib/utils";
import { ActionButton } from "./action-button";
import { Options } from "./options";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";
import { Field, Input, Select, Switch, Textarea } from "./ui/form";
import { useAction } from "./use-action";

const form = (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); return Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>; };

export function LaunchWorkflow({ siteId }: { siteId: string }) {
  const { pending, run } = useAction();
  return (
    <form className="flex flex-wrap items-end gap-4" onSubmit={(e) => { const f = form(e); run(() => launchWorkflow({ siteId, articleCount: f.n }), { success: "Proceso en marcha" }); }}>
      <Field label="Artículos para empezar">{(p) => <Input {...p} name="n" type="number" min={1} max={30} defaultValue={5} className="w-28" />}</Field>
      <Button type="submit" disabled={pending}>Poner en marcha</Button>
    </form>
  );
}
export const SyncButton = ({ siteId }: { siteId: string }) => <ActionButton size="sm" variant="outline" action={() => syncMetrics({ siteId })} success="Actualizando. Los datos llegarán en unos segundos.">Actualizar datos</ActionButton>;
export const SitemapButton = ({ siteId }: { siteId: string }) => <ActionButton size="sm" variant="outline" action={() => sendSitemap({ siteId })} success="Sitemap enviado a Google">Enviar sitemap</ActionButton>;

export function InspectForm({ siteId, paths }: { siteId: string; paths: string[] }) {
  const { pending, run } = useAction();
  const [r, setR] = useState<{ state: string; crawled: string | null } | null>(null);
  return (
    <form className="grid gap-3" onSubmit={(e) => { const f = form(e); run(() => inspectUrl({ siteId, path: f.path! }), { onOk: setR }); }}>
      <div className="flex flex-wrap items-end gap-3"><Field label="Consultar indexación" className="min-w-64 flex-1">{(p) => <Select {...p} name="path">{paths.map((x) => <option key={x}>{x}</option>)}</Select>}</Field><Button type="submit" variant="outline" disabled={pending}>Consultar</Button></div>
      {r && <p aria-live="polite">{r.state}. <span className="text-muted-foreground">Último rastreo: {formatDate(r.crawled, true)}</span></p>}
    </form>
  );
}

export function SeoForm({ siteId, initial, disabled, google, properties }: { siteId: string; disabled: boolean; google: boolean; properties: string[]; initial: { seo: SeoConfig; gaMeasurementId: string; ga4PropertyId: string; gscProperty: string } }) {
  const [d, setD] = useState(initial);
  const { pending, run } = useAction();
  const seo = (p: Partial<SeoConfig>) => setD({ ...d, seo: { ...d.seo, ...p } });
  return (
    <form onSubmit={(e) => { e.preventDefault(); run(() => saveSeo({ siteId, ...d }), { success: "SEO guardado. Se aplica en la próxima publicación." }); }}>
      <fieldset disabled={disabled} className="grid gap-5">
        <Switch label="Permitir que los buscadores indexen la web" checked={d.seo.indexable} onCheckedChange={(v) => seo({ indexable: v })} />
        <Switch label="Añadir el nombre de la web al título de cada página" checked={d.seo.titleSuffix} onCheckedChange={(v) => seo({ titleSuffix: v })} />
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Propiedad de Search Console" hint={google ? "Verifica antes el dominio en Search Console." : "Conecta Google en Integraciones para elegirla."}>{(p) => <Select {...p} value={d.gscProperty} disabled={!google} onChange={(e) => setD({ ...d, gscProperty: e.target.value })}><option value="">Sin elegir</option>{[...new Set([...properties, d.gscProperty].filter(Boolean))].map((x) => <option key={x}>{x}</option>)}</Select>}</Field>
          <Field label="Código de verificación de Google" hint="El valor de content de la etiqueta google-site-verification.">{(p) => <Input {...p} value={d.seo.verificationTag} onChange={(e) => seo({ verificationTag: e.target.value })} />}</Field>
          <Field label="ID de medición de Analytics" hint="Añade la etiqueta a la web. Respeta el consentimiento.">{(p) => <Input {...p} placeholder="G-XXXXXXXXXX" value={d.gaMeasurementId} onChange={(e) => setD({ ...d, gaMeasurementId: e.target.value })} />}</Field>
          <Field label="ID de propiedad de Analytics 4" hint="Número de la propiedad, para leer las sesiones orgánicas.">{(p) => <Input {...p} inputMode="numeric" value={d.ga4PropertyId} onChange={(e) => setD({ ...d, ga4PropertyId: e.target.value })} />}</Field>
          <Field label="Usuario de X" hint="Para las tarjetas al compartir. Opcional.">{(p) => <Input {...p} placeholder="@miweb" value={d.seo.twitter} onChange={(e) => seo({ twitter: e.target.value })} />}</Field>
        </div>
        <div><Button type="submit" disabled={pending}>Guardar</Button></div>
      </fieldset>
    </form>
  );
}

export function RedirectsEditor({ siteId, items, disabled }: { siteId: string; disabled: boolean; items: { id: string; from: string; to: string }[] }) {
  const { pending, run } = useAction();
  return (
    <div className="grid gap-4">
      {items.length > 0 && <ul className="grid gap-2">{items.map((r) => <li key={r.id} className="flex items-center justify-between gap-3 border-b pb-2"><span className="min-w-0 break-all font-mono text-[13px]">{r.from} <span className="text-muted-foreground">a</span> {r.to}</span>{!disabled && <ActionButton size="sm" variant="ghost" action={() => deleteRedirect({ siteId, id: r.id })} aria-label={`Quitar la redirección de ${r.from}`}>Quitar</ActionButton>}</li>)}</ul>}
      {!disabled && <form className="grid items-end gap-3 sm:grid-cols-[1fr_1fr_auto]" onSubmit={(e) => { const el = e.currentTarget; const f = form(e); run(() => addRedirect({ siteId, fromPath: f.from!, toPath: f.to! }), { success: "Redirección añadida", onOk: () => el.reset() }); }}>
        <Field label="Desde">{(p) => <Input {...p} name="from" placeholder="/ruta-antigua" required />}</Field><Field label="Hacia">{(p) => <Input {...p} name="to" placeholder="/ruta-nueva" required />}</Field><Button type="submit" variant="outline" disabled={pending}>Añadir</Button>
      </form>}
    </div>
  );
}

export function LegalForm({ siteId, initial: i, disabled }: { siteId: string; initial: Legal; disabled: boolean }) {
  const { pending, run } = useAction();
  const [regen, setRegen] = useState(true);
  return (
    <form onSubmit={(e) => { const f = form(e); run(() => saveLegal({ siteId, legal: { ownerName: f.ownerName!, taxId: f.taxId!, address: f.address!, email: f.email! }, regenerate: regen }), { success: regen ? "Datos guardados y textos actualizados" : "Datos guardados" }); }}>
      <fieldset disabled={disabled} className="grid gap-4">
        <Field label="Nombre o razón social">{(p) => <Input {...p} name="ownerName" defaultValue={i.ownerName} autoComplete="off" />}</Field>
        <Field label="NIF o identificación fiscal">{(p) => <Input {...p} name="taxId" defaultValue={i.taxId} autoComplete="off" />}</Field>
        <Field label="Dirección">{(p) => <Input {...p} name="address" defaultValue={i.address} autoComplete="off" />}</Field>
        <Field label="Email de contacto">{(p) => <Input {...p} name="email" type="email" defaultValue={i.email} autoComplete="off" />}</Field>
        <Switch label="Regenerar los textos legales" hint="Sustituye los tres textos, incluidos tus cambios. Habrá que confirmar la revisión." checked={regen} onCheckedChange={setRegen} />
        <div><Button type="submit" disabled={pending}>Guardar</Button></div>
      </fieldset>
    </form>
  );
}

export function BasicsForm({ siteId, initial: i, disabled, baseDomain, imageAi }: { siteId: string; disabled: boolean; baseDomain: string; imageAi: boolean; initial: { imageMode: string; name: string; tagline: string; description: string; niche: string; audience: string; monetizationGoal: string; country: string; slug: string } }) {
  const { pending, run } = useAction();
  return (
    <form onSubmit={(e) => { const f = form(e) as typeof i; run(() => updateBasics({ siteId, ...f }), { success: "Cambios guardados" }); }}>
      <fieldset disabled={disabled} className="grid gap-5 sm:grid-cols-2">
        <Field label="Nombre">{(p) => <Input {...p} name="name" defaultValue={i.name} required />}</Field>
        <Field label="Lema">{(p) => <Input {...p} name="tagline" defaultValue={i.tagline} maxLength={160} />}</Field>
        <Field label="Descripción de la portada" hint="Meta description: entre 70 y 160 caracteres." className="sm:col-span-2">{(p) => <Textarea {...p} name="description" defaultValue={i.description} maxLength={200} />}</Field>
        <Field label="Nicho">{(p) => <Input {...p} name="niche" defaultValue={i.niche} required />}</Field>
        <Field label="País objetivo">{(p) => <Select {...p} name="country" defaultValue={i.country}><Options of={COUNTRIES} /></Select>}</Field>
        <Field label="Público objetivo">{(p) => <Textarea {...p} name="audience" defaultValue={i.audience} maxLength={300} />}</Field>
        <Field label="Objetivo de monetización">{(p) => <Textarea {...p} name="monetizationGoal" defaultValue={i.monetizationGoal} maxLength={300} />}</Field>
        <Field label="Imágenes de los artículos nuevos" hint={imageAi ? "Con IA, cada foto cuesta unos 0,07 USD en tu cuenta de Google." : "Para generar fotos con IA, conecta Gemini en Integraciones. Hasta entonces se usan fotos libres."}>{(p) => <Select {...p} name="imageMode" defaultValue={i.imageMode}><Options of={IMAGE_MODES} /></Select>}</Field>
        <Field label="Dirección provisional" hint={`${i.slug}.${baseDomain}`}>{(p) => <Input {...p} name="slug" defaultValue={i.slug} spellCheck={false} />}</Field>
        <div className="sm:col-span-2"><Button type="submit" disabled={pending}>Guardar</Button></div>
      </fieldset>
    </form>
  );
}
export const OnlineButton = ({ siteId, online }: { siteId: string; online: boolean }) => online
  ? <ActionButton variant="outline" action={() => setSiteOnline({ siteId, online: false })} success="Web despublicada" confirm={{ title: "Despublicar la web", text: "Dejará de verse en internet. Puedes volver a activarla cuando quieras.", label: "Despublicar" }}>Despublicar</ActionButton>
  : <ActionButton variant="outline" action={() => setSiteOnline({ siteId, online: true })} success="Web activada">Volver a activar</ActionButton>;

export function DeleteSite({ siteId, name }: { siteId: string; name: string }) {
  const router = useRouter();
  const { pending, run } = useAction();
  const [v, setV] = useState("");
  return (
    <Dialog trigger={<Button variant="danger">Borrar web</Button>} title={`Borrar ${name}`} description="Se borran los artículos, las imágenes, las versiones y las copias de seguridad. No se puede deshacer: descarga antes una copia si la necesitas.">
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); run(() => deleteSite({ siteId, confirm: v }), { success: "Web borrada", onOk: () => router.push("/sites") }); }}>
        <Field label={`Escribe «${name}» para confirmar`}>{(p) => <Input {...p} value={v} onChange={(e) => setV(e.target.value)} autoComplete="off" />}</Field>
        <Button type="submit" variant="danger" disabled={pending || v.trim() !== name}>Borrar definitivamente</Button>
      </form>
    </Dialog>
  );
}
