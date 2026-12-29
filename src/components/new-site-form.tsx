"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { generateSite } from "@/actions/sites";
import { COUNTRIES, IMAGE_MODES, LANGUAGES, SITE_TYPES, VISUAL_STYLES } from "@/lib/options";
import { cn } from "@/lib/utils";
import { Options } from "./options";
import { Button } from "./ui/button";
import { Card, CardBody, CardHeader } from "./ui/card";
import { Field, Input, Select, Switch, Textarea } from "./ui/form";
import { useAction } from "./use-action";

const STYLE_HELP: Record<string, string> = { editorial: "Serif, aire de revista", minimal: "Neutro, mucho espacio", tecnico: "Preciso, azul sobrio", calido: "Tonos tierra, formas suaves", audaz: "Contraste y titulares grandes" };

export function NewSiteForm({ ai, imageAi, initial }: { ai: boolean; imageAi: boolean; initial: { niche: string; language: string; country: string; researchId?: string } }) {
  const router = useRouter();
  const { pending, run } = useAction();
  const [auto, setAuto] = useState(ai);
  const [style, setStyle] = useState("editorial");
  return (
    <form className="grid gap-6" onSubmit={(e) => {
      e.preventDefault();
      const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>;
      run(() => generateSite({ name: f.name!, niche: f.niche!, language: f.language!, country: f.country!, audience: f.audience, siteType: f.siteType!, visualStyle: style, imageMode: f.imageMode, monetizationGoal: f.monetizationGoal, domain: f.domain, articleCount: f.articleCount ?? 5, auto, researchId: initial.researchId }), {
        onOk: (d) => { if (d.warning) toast.warning(d.warning, { duration: 12000 }); router.push(`/sites/${d.id}`); },
      });
    }}>
      <Card>
        <CardHeader title="Proyecto" />
        <CardBody className="grid gap-5 sm:grid-cols-2">
          <Field label="Nombre del proyecto">{(p) => <Input {...p} name="name" required minLength={2} maxLength={80} autoFocus />}</Field>
          <Field label="Tipo de web">{(p) => <Select {...p} name="siteType"><Options of={SITE_TYPES} /></Select>}</Field>
          <Field label="Nicho" className="sm:col-span-2" hint="Cuanto más concreto, mejor. Por ejemplo: huertos urbanos en balcones pequeños.">{(p) => <Input {...p} name="niche" required minLength={3} maxLength={300} defaultValue={initial.niche} />}</Field>
          <Field label="Idioma">{(p) => <Select {...p} name="language" defaultValue={initial.language}><Options of={LANGUAGES} /></Select>}</Field>
          <Field label="País objetivo">{(p) => <Select {...p} name="country" defaultValue={initial.country}><Options of={COUNTRIES} /></Select>}</Field>
          <Field label="Público objetivo" className="sm:col-span-2" hint="Opcional">{(p) => <Textarea {...p} name="audience" maxLength={300} />}</Field>
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Estilo visual" description="Es el punto de partida. Después podrás cambiar colores, letra, logotipo y composición." />
        <CardBody>
          <div role="radiogroup" aria-label="Estilo visual" className="grid gap-3 sm:grid-cols-5">
            {Object.entries(VISUAL_STYLES).map(([k, label]) => (
              <label key={k} className={cn("rounded-lg border p-3 transition-colors focus-within:outline-2 focus-within:outline-ring", style === k ? "border-ring bg-info-soft" : "hover:border-foreground/30")}>
                <input type="radio" name="style" value={k} checked={style === k} onChange={() => setStyle(k)} className="sr-only" />
                <span className="block font-medium">{label}</span><span className="text-[13px] text-muted-foreground">{STYLE_HELP[k]}</span>
              </label>
            ))}
          </div>
          <Field label="Imágenes de los artículos" className="mt-5 max-w-md" hint={imageAi ? "Con IA, cada foto cuesta unos 0,07 USD en tu cuenta de Google. Las reales son gratis." : "Las fotos reales se buscan con licencia de uso comercial y se acredita a su autor. Para generarlas con IA, conecta Gemini en Integraciones."}>{(p) => <Select {...p} name="imageMode"><Options of={imageAi ? IMAGE_MODES : { free: IMAGE_MODES.free!, illustration: IMAGE_MODES.illustration! }} /></Select>}</Field>
        </CardBody>
      </Card>
      <Card>
        <CardHeader title="Publicación y monetización" />
        <CardBody className="grid gap-5 sm:grid-cols-2">
          <Field label="Dominio" hint="Opcional. Puedes añadirlo más tarde.">{(p) => <Input {...p} name="domain" placeholder="miweb.com" autoCapitalize="none" spellCheck={false} />}</Field>
          <Field label="Objetivo de monetización" hint="Opcional">{(p) => <Input {...p} name="monetizationGoal" maxLength={300} placeholder="Publicidad con AdSense" />}</Field>
        </CardBody>
      </Card>
      <Card>
        <CardBody className="grid gap-5">
          <Switch label="Poner en marcha la creación automática" hint={ai ? "La IA investiga, define la estructura, diseña, escribe las páginas, prepara el calendario y redacta los primeros borradores. Se detiene para que revises los artículos y los textos legales y, cuando los apruebas, publica la web." : "Necesita una clave de Claude en Integraciones."} checked={auto} onCheckedChange={setAuto} disabled={!ai} />
          {auto && <Field label="Artículos para empezar" className="max-w-52" hint="Cada uno consume saldo de tu cuenta de Claude.">{(p) => <Input {...p} name="articleCount" type="number" min={1} max={30} defaultValue={5} />}</Field>}
        </CardBody>
      </Card>
      <div className="flex justify-end"><Button type="submit" disabled={pending}>{pending ? "Creando la web" : "Crear web"}</Button></div>
    </form>
  );
}
