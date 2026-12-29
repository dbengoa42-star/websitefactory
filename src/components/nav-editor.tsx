"use client";
import { ArrowDown, ArrowUp, X } from "lucide-react";
import { useState } from "react";
import { updateNavigation } from "@/actions/sites";
import type { Link } from "@/lib/site-config";
import { Button } from "./ui/button";
import { Card, CardBody, CardHeader } from "./ui/card";
import { Field, Input, Textarea } from "./ui/form";
import { useAction } from "./use-action";

function Links({ value, onChange, name }: { value: Link[]; onChange: (v: Link[]) => void; name: string }) {
  const move = (i: number, d: number) => { const n = [...value]; [n[i], n[i + d]] = [n[i + d]!, n[i]!]; onChange(n); };
  return (
    <div className="grid gap-2">
      {value.map((l, i) => (
        <div key={i} className="flex gap-1.5">
          <Input aria-label={`${name}: texto del enlace ${i + 1}`} value={l.label} onChange={(e) => onChange(value.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
          <Input aria-label={`${name}: dirección del enlace ${i + 1}`} value={l.href} className="font-mono text-[13px]" onChange={(e) => onChange(value.map((x, j) => (j === i ? { ...x, href: e.target.value } : x)))} />
          <Button size="icon" variant="ghost" aria-label="Subir" disabled={i === 0} onClick={() => move(i, -1)}><ArrowUp /></Button>
          <Button size="icon" variant="ghost" aria-label="Bajar" disabled={i === value.length - 1} onClick={() => move(i, 1)}><ArrowDown /></Button>
          <Button size="icon" variant="ghost" aria-label="Quitar" onClick={() => onChange(value.filter((_, j) => j !== i))}><X /></Button>
        </div>
      ))}
      {value.length < 12 && <div><Button size="sm" variant="outline" onClick={() => onChange([...value, { label: "", href: "/" }])}>Añadir enlace</Button></div>}
    </div>
  );
}
export function NavEditor({ siteId, initial, disabled }: { siteId: string; disabled: boolean; initial: { nav: Link[]; footer: { text: string; links: Link[] } } }) {
  const [nav, setNav] = useState(initial.nav), [footer, setFooter] = useState(initial.footer);
  const { pending, run } = useAction();
  return (
    <Card><CardHeader title="Navegación y pie" description="Las páginas legales y de contacto siempre aparecen en el pie." /><CardBody>
      <form onSubmit={(e) => { e.preventDefault(); run(() => updateNavigation({ siteId, nav, footer }), { success: "Navegación guardada" }); }}>
        <fieldset disabled={disabled} className="grid gap-6">
          <div className="grid gap-6 lg:grid-cols-2"><div className="grid content-start gap-2"><h3 className="text-[13px] font-medium">Menú principal</h3><Links name="Menú" value={nav} onChange={setNav} /></div><div className="grid content-start gap-2"><h3 className="text-[13px] font-medium">Enlaces adicionales del pie</h3><Links name="Pie" value={footer.links} onChange={(links) => setFooter({ ...footer, links })} /></div></div>
          <Field label="Texto del pie">{(p) => <Textarea {...p} maxLength={500} value={footer.text} onChange={(e) => setFooter({ ...footer, text: e.target.value })} />}</Field>
          <div><Button type="submit" disabled={pending}>Guardar navegación</Button></div>
        </fieldset>
      </form>
    </CardBody></Card>
  );
}
