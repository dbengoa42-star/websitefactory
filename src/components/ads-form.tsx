"use client";
import { useState } from "react";
import { saveAds } from "@/actions/sites";
import { PLACEMENTS } from "@/lib/options";
import { Button } from "./ui/button";
import { Card, CardBody, CardHeader } from "./ui/card";
import { Field, Input, Select, Switch, Textarea } from "./ui/form";
import { useAction } from "./use-action";

type Data = Omit<Parameters<typeof saveAds>[0], "siteId">;
export function AdsForm({ siteId, initial, disabled }: { siteId: string; initial: Data; disabled: boolean }) {
  const [d, setD] = useState(initial);
  const { pending, run } = useAction();
  const set = (p: Partial<Data>) => setD({ ...d, ...p });
  const slot = (i: number, p: Partial<Data["slots"][number]>) => set({ slots: d.slots.map((s, j) => (j === i ? { ...s, ...p } : s)) });
  return (
    <form onSubmit={(e) => { e.preventDefault(); run(() => saveAds({ siteId, ...d }), { success: "Anuncios guardados. Se aplican en la próxima publicación." }); }}>
      <fieldset disabled={disabled} className="grid gap-6">
        <Card><CardHeader title="Cuenta y anuncios" /><CardBody className="grid gap-5">
          <Field label="Publisher ID" hint="Está en AdSense, en Cuenta. Con él se generan el código de verificación y ads.txt, aunque los anuncios estén apagados." className="max-w-sm">{(p) => <Input {...p} value={d.publisherId} onChange={(e) => set({ publisherId: e.target.value })} placeholder="pub-0000000000000000" spellCheck={false} />}</Field>
          <Switch label="Mostrar anuncios en esta web" checked={d.adsEnabled} onCheckedChange={(v) => set({ adsEnabled: v })} />
          <Switch label="Anuncios automáticos" hint="Google elige las posiciones según lo que configures en AdSense." checked={d.autoAds} onCheckedChange={(v) => set({ autoAds: v })} />
        </CardBody></Card>
        <Card><CardHeader title="Bloques de anuncios" description="Crea cada bloque en AdSense, en Anuncios, Por bloque de anuncios, y pega aquí su ID. Los artículos de menos de 300 palabras no llevan anuncios." />
          <CardBody className="grid gap-5">
            {d.slots.map((s, i) => {
              const info = PLACEMENTS[s.placement]!;
              return (
                <div key={s.placement} className="grid items-start gap-3 border-b pb-5 last:border-0 last:pb-0 sm:grid-cols-[1fr_10rem_10rem]">
                  <Switch label={info.label} hint={info.help} className="justify-start sm:flex-row-reverse sm:justify-end" checked={s.enabled} onCheckedChange={(v) => slot(i, { enabled: v })} />
                  <Input aria-label={`ID del bloque: ${info.label}`} placeholder="ID del bloque" inputMode="numeric" value={s.slotId} onChange={(e) => slot(i, { slotId: e.target.value })} />
                  <Select aria-label={`Dispositivos: ${info.label}`} value={s.placement === "SIDEBAR" ? "DESKTOP" : s.device} disabled={s.placement === "SIDEBAR"} onChange={(e) => slot(i, { device: e.target.value as "ALL" })}><option value="ALL">Todos</option><option value="MOBILE">Solo móvil</option><option value="DESKTOP">Solo escritorio</option></Select>
                </div>
              );
            })}
          </CardBody></Card>
        <Card><CardHeader title="Consentimiento" /><CardBody className="grid gap-5">
          <Field label="Sistema de consentimiento" hint={d.consentMode === "GOOGLE_CMP" ? "Activa el mensaje para el EEE, Reino Unido y Suiza en AdSense, en Privacidad y mensajes. Se muestra con el propio código de AdSense." : "Banner propio con Consent Mode. No está certificado por Google, así que en el EEE, Reino Unido y Suiza no sirve para anuncios personalizados. Los anuncios no se cargan hasta que la persona acepta."}>{(p) => <Select {...p} className="max-w-sm" value={d.consentMode} onChange={(e) => set({ consentMode: e.target.value as "BUILTIN" })}><option value="GOOGLE_CMP">Mensaje de Google (certificado)</option><option value="BUILTIN">Banner propio</option></Select>}</Field>
          <Field label="Líneas adicionales de ads.txt" hint="Solo si trabajas con otras redes. Una por línea.">{(p) => <Textarea {...p} className="font-mono text-[13px]" value={d.adsTxtExtra} onChange={(e) => set({ adsTxtExtra: e.target.value })} />}</Field>
        </CardBody></Card>
        <div><Button type="submit" disabled={pending}>Guardar anuncios</Button></div>
      </fieldset>
    </form>
  );
}
