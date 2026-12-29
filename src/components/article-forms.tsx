"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createArticle, planCalendar } from "@/actions/content";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";
import { Field, Input, Select, Textarea } from "./ui/form";
import { useAction } from "./use-action";

export function NewArticle({ siteId, categories }: { siteId: string; categories: { id: string; name: string }[] }) {
  const router = useRouter();
  const { pending, run } = useAction();
  return (
    <Dialog trigger={<Button size="sm">Nuevo artículo</Button>} title="Nuevo artículo">
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>; run(() => createArticle({ siteId, title: f.title!, primaryKeyword: f.kw, categoryId: f.cat, brief: f.brief }), { onOk: (d) => router.push(`/sites/${siteId}/articles/${d.id}`) }); }}>
        <Field label="Título o tema">{(p) => <Input {...p} name="title" required minLength={3} />}</Field>
        <Field label="Búsqueda principal">{(p) => <Input {...p} name="kw" />}</Field>
        <Field label="Categoría">{(p) => <Select {...p} name="cat"><option value="">Sin categoría</option>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>}</Field>
        <Field label="Indicaciones" hint="Qué debe responder, qué experiencia o datos propios quieres aportar.">{(p) => <Textarea {...p} name="brief" maxLength={3000} />}</Field>
        <Button type="submit" disabled={pending}>Crear</Button>
      </form>
    </Dialog>
  );
}
export function PlanButton({ siteId }: { siteId: string }) {
  const [open, setOpen] = useState(false);
  const { pending, run } = useAction();
  return (
    <Dialog open={open} onOpenChange={setOpen} trigger={<Button size="sm" variant="outline">Proponer ideas con IA</Button>} title="Proponer artículos" description="La IA elige temas de tus palabras clave, evita los que ya tienes y les pone fecha en el calendario. No los redacta todavía.">
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); const n = String(new FormData(e.currentTarget).get("n")); run(() => planCalendar({ siteId, count: n }), { success: (d) => `${d.added} artículos añadidos al calendario`, onOk: () => setOpen(false) }); }}>
        <Field label="Cuántos">{(p) => <Input {...p} name="n" type="number" min={1} max={30} defaultValue={10} className="w-28" />}</Field>
        <Button type="submit" disabled={pending}>{pending ? "Preparando propuestas" : "Proponer"}</Button>
      </form>
    </Dialog>
  );
}
