"use client";
import { useRouter } from "next/navigation";
import { startResearch } from "@/actions/content";
import { COUNTRIES, LANGUAGES } from "@/lib/options";
import { Options } from "./options";
import { Button } from "./ui/button";
import { Card, CardBody } from "./ui/card";
import { Field, Input, Select } from "./ui/form";
import { useAction } from "./use-action";

export function ResearchForm({ disabled }: { disabled: boolean }) {
  const router = useRouter();
  const { pending, run } = useAction();
  return (
    <Card><CardBody>
      <form className="grid items-end gap-4 sm:grid-cols-[1fr_10rem_10rem_auto]" onSubmit={(e) => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>; run(() => startResearch({ niche: f.niche!, language: f.language!, country: f.country! }), { onOk: (d) => router.push(`/research/${d.id}`) }); }}>
        <Field label="Nicho o tema">{(p) => <Input {...p} name="niche" required minLength={3} maxLength={300} placeholder="Senderismo con perros" />}</Field>
        <Field label="Idioma">{(p) => <Select {...p} name="language"><Options of={LANGUAGES} /></Select>}</Field>
        <Field label="País">{(p) => <Select {...p} name="country"><Options of={COUNTRIES} /></Select>}</Field>
        <Button type="submit" disabled={disabled || pending}>Investigar</Button>
      </form>
    </CardBody></Card>
  );
}
