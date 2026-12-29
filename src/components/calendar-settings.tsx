"use client";
import { useState } from "react";
import { saveSeo } from "@/actions/sites";
import type { SeoConfig } from "@/lib/site-config";
import { Button } from "./ui/button";
import { Field, Input, Switch } from "./ui/form";
import { useAction } from "./use-action";

export function CalendarSettings({ siteId, seo, rest, disabled, ai }: { siteId: string; seo: SeoConfig; rest: { gaMeasurementId: string; ga4PropertyId: string; gscProperty: string }; disabled: boolean; ai: boolean }) {
  const [n, setN] = useState(seo.articlesPerWeek), [auto, setAuto] = useState(seo.autoGenerate);
  const { pending, run } = useAction();
  return (
    <form onSubmit={(e) => { e.preventDefault(); run(() => saveSeo({ siteId, seo: { ...seo, articlesPerWeek: n, autoGenerate: auto }, ...rest }), { success: "Ritmo guardado" }); }}>
      <fieldset disabled={disabled} className="grid max-w-xl gap-5">
        <Field label="Artículos por semana" hint="Se usa para repartir las propuestas nuevas.">{(p) => <Input {...p} type="number" min={1} max={14} className="w-28" value={n} onChange={(e) => setN(+e.target.value)} />}</Field>
        <Switch label="Generar los borradores automáticamente" hint={ai ? "Tres días antes de cada fecha. Quedan en revisión y no se publican sin tu aprobación." : "Necesita una clave de Claude en Integraciones."} checked={auto} disabled={!ai && !auto} onCheckedChange={setAuto} />
        <div><Button type="submit" disabled={pending}>Guardar</Button></div>
      </fieldset>
    </form>
  );
}
