"use client";
import { Monitor, Smartphone } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { updateDesign } from "@/actions/sites";
import { FONTS, LAYOUTS, LOGO_SHAPES, type Brand, type Theme } from "@/lib/site-config";
import { cn } from "@/lib/utils";
import { Options } from "./options";
import { Button } from "./ui/button";
import { Card, CardBody, CardHeader } from "./ui/card";
import { Field, Input, Select, Switch } from "./ui/form";
import { useAction } from "./use-action";

const COLORS = [["primary", "Principal"], ["accent", "Acento"], ["background", "Fondo"], ["surface", "Superficies"], ["text", "Texto"]] as const;
const SHAPES: Record<(typeof LOGO_SHAPES)[number], string> = { circulo: "Círculo", cuadrado: "Cuadrado", arco: "Arco", hoja: "Hoja", ondas: "Ondas", diagonal: "Diagonal", anillo: "Anillo", bloques: "Bloques" };

export function DesignEditor({ siteId, initial, disabled, preview, version }: { siteId: string; disabled: boolean; preview: string; version: number; initial: { theme: Theme; brand: Brand } }) {
  const [theme, setTheme] = useState(initial.theme), [brand, setBrand] = useState(initial.brand), [mobile, setMobile] = useState(false);
  const { pending, run } = useAction();
  const t = (p: Partial<Theme>) => setTheme({ ...theme, ...p });
  return (
    <div className="grid items-start gap-6 lg:grid-cols-[21rem_1fr]">
      <Card><CardHeader title="Identidad" /><CardBody>
        <form onSubmit={(e) => { e.preventDefault(); run(() => updateDesign({ siteId, theme, brand }), { success: "Diseño guardado", onOk: (d) => { if (d.adjusted) toast.info("Hemos ajustado algún color para que el texto se lea bien."); } }); }}>
          <fieldset disabled={disabled} className="grid gap-5">
            <div className="grid gap-3">{COLORS.map(([k, label]) => <div key={k} className="flex items-center justify-between gap-3"><label htmlFor={`c-${k}`} className="text-[13px] font-medium">{label}</label><div className="flex gap-2"><Input type="color" aria-label={`Selector: ${label}`} value={/^#[0-9a-f]{6}$/i.test(theme[k]) ? theme[k] : "#000000"} onChange={(e) => t({ [k]: e.target.value })} /><Input id={`c-${k}`} className="w-28 font-mono" value={theme[k]} onChange={(e) => t({ [k]: e.target.value })} pattern="#[0-9a-fA-F]{6}" /></div></div>)}</div>
            <Field label="Letra de los titulares">{(p) => <Select {...p} value={theme.headingFont} onChange={(e) => t({ headingFont: e.target.value as Theme["headingFont"] })}><Options of={FONTS} /></Select>}</Field>
            <Field label="Letra del texto">{(p) => <Select {...p} value={theme.bodyFont} onChange={(e) => t({ bodyFont: e.target.value as Theme["bodyFont"] })}><Options of={FONTS} /></Select>}</Field>
            <Field label="Composición de los listados">{(p) => <Select {...p} value={theme.layout} onChange={(e) => t({ layout: e.target.value as Theme["layout"] })}><Options of={LAYOUTS} /></Select>}</Field>
            <Field label={`Redondeo: ${theme.radius} px`}>{(p) => <input {...p} type="range" min={0} max={24} value={theme.radius} onChange={(e) => t({ radius: +e.target.value })} className="accent-[var(--ring)]" />}</Field>
            <div className="grid grid-cols-[1fr_6rem] gap-3"><Field label="Forma del logotipo">{(p) => <Select {...p} value={brand.logoShape} onChange={(e) => setBrand({ ...brand, logoShape: e.target.value as Brand["logoShape"] })}><Options of={SHAPES} /></Select>}</Field><Field label="Letras">{(p) => <Input {...p} maxLength={2} value={brand.monogram} onChange={(e) => setBrand({ ...brand, monogram: e.target.value })} />}</Field></div>
            <Switch label="Mostrar el nombre junto al logotipo" checked={brand.showName} onCheckedChange={(v) => setBrand({ ...brand, showName: v })} />
            <Button type="submit" disabled={pending}>Guardar diseño</Button>
          </fieldset>
        </form>
      </CardBody></Card>
      <Card className="overflow-hidden">
        <div className="flex items-center justify-between border-b px-5 py-3"><h2 className="font-semibold">Vista previa</h2><div className="flex gap-1"><Button size="icon" variant="ghost" aria-label="Ver en escritorio" aria-pressed={!mobile} className={cn(!mobile && "bg-accent")} onClick={() => setMobile(false)}><Monitor /></Button><Button size="icon" variant="ghost" aria-label="Ver en móvil" aria-pressed={mobile} className={cn(mobile && "bg-accent")} onClick={() => setMobile(true)}><Smartphone /></Button></div></div>
        <div className="grid justify-items-center bg-muted"><iframe key={version} src={preview} title="Vista previa de la web" sandbox="allow-scripts" className={cn("h-[760px] border-0 bg-white", mobile ? "w-[390px] max-w-full" : "w-full")} /></div>
      </Card>
    </div>
  );
}
