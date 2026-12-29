"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { startNicheStudy, startResearch } from "@/actions/content";
import { COUNTRIES, LANGUAGES } from "@/lib/options";
import { Options } from "./options";
import { Button } from "./ui/button";
import { Card, CardBody, CardHeader } from "./ui/card";
import { Field, Input, Select, Switch, Textarea } from "./ui/form";
import { useAction } from "./use-action";

const read = (e: React.FormEvent<HTMLFormElement>) => { e.preventDefault(); return Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>; };
const Market = () => <>
  <Field label="Idioma">{(p) => <Select {...p} name="language"><Options of={LANGUAGES} /></Select>}</Field>
  <Field label="País">{(p) => <Select {...p} name="country"><Options of={COUNTRIES} /></Select>}</Field>
</>;

export function NicheStudyForm({ disabled }: { disabled: boolean }) {
  const router = useRouter();
  const { pending, run } = useAction();
  const [own, setOwn] = useState(false), [avoid, setAvoid] = useState(true);
  return (
    <Card>
      <CardHeader title="Buscar y comparar nichos" description="Propone varios nichos, los puntúa con los mismos criterios y te dice en qué se basa." />
      <CardBody>
        <form className="grid gap-5" onSubmit={(e) => { const f = read(e); run(() => startNicheStudy({ interests: f.interests, candidates: own ? f.candidates : "", language: f.language!, country: f.country!, avoidSensitive: avoid }), { onOk: (d) => router.push(`/research/compare/${d.id}`) }); }}>
          <Field label="Qué te interesa o de qué sabes" hint="Opcional. Escribir sobre algo que conoces ayuda a que los artículos aporten algo propio.">{(p) => <Textarea {...p} name="interests" maxLength={600} placeholder="Cocina, viajes en furgoneta, bricolaje en casa" />}</Field>
          <Switch label="Ya tengo una lista de nichos" hint="Compara los tuyos en vez de proponer otros." checked={own} onCheckedChange={setOwn} />
          {own && <Field label="Nichos que quieres comparar" hint="Uno por línea, de dos a ocho.">{(p) => <Textarea {...p} name="candidates" required maxLength={2500} className="min-h-28" />}</Field>}
          {!own && <Switch label="Evitar temas sensibles" hint="Salud, dinero, legal, apuestas y otros que Google revisa con más rigor." checked={avoid} onCheckedChange={setAvoid} />}
          <div className="grid items-end gap-4 sm:grid-cols-[12rem_12rem_auto]"><Market /><div><Button type="submit" disabled={disabled || pending}>{own ? "Comparar nichos" : "Buscar nichos"}</Button></div></div>
        </form>
      </CardBody>
    </Card>
  );
}

export function ResearchForm({ disabled }: { disabled: boolean }) {
  const router = useRouter();
  const { pending, run } = useAction();
  return (
    <Card>
      <CardHeader title="Investigar un nicho" description="Análisis completo de un tema que ya tienes elegido: subnichos, competencia, palabras clave e ideas." />
      <CardBody>
        <form className="grid items-end gap-4 sm:grid-cols-[1fr_10rem_10rem_auto]" onSubmit={(e) => { const f = read(e); run(() => startResearch({ niche: f.niche!, language: f.language!, country: f.country! }), { onOk: (d) => router.push(`/research/${d.id}`) }); }}>
          <Field label="Nicho o tema">{(p) => <Input {...p} name="niche" required minLength={3} maxLength={300} placeholder="Senderismo con perros" />}</Field>
          <Market />
          <Button type="submit" variant="outline" disabled={disabled || pending}>Investigar</Button>
        </form>
      </CardBody>
    </Card>
  );
}

export function ResearchNicheButton({ niche, language, country }: { niche: string; language: string; country: string }) {
  const router = useRouter();
  const { pending, run } = useAction();
  return <Button size="sm" variant="outline" disabled={pending} onClick={() => run(() => startResearch({ niche, language, country }), { onOk: (d) => router.push(`/research/${d.id}`) })}>Investigar a fondo</Button>;
}
