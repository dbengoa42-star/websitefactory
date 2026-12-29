"use client";
import { useState } from "react";
import { saveCategory } from "@/actions/sites";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";
import { Field, Input, Textarea } from "./ui/form";
import { useAction } from "./use-action";

export function CategoryForm({ siteId, initial: i }: { siteId: string; initial?: { id: string; name: string; slug: string; description: string } }) {
  const [open, setOpen] = useState(false);
  const { pending, run } = useAction();
  return (
    <Dialog open={open} onOpenChange={setOpen} title={i ? "Editar categoría" : "Nueva categoría"} trigger={<Button size="sm" variant={i ? "ghost" : "outline"}>{i ? "Editar" : "Nueva categoría"}</Button>}>
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>; run(() => saveCategory({ siteId, id: i?.id, name: f.name!, slug: f.slug, description: f.description }), { success: "Categoría guardada", onOk: () => setOpen(false) }); }}>
        <Field label="Nombre">{(p) => <Input {...p} name="name" defaultValue={i?.name} required minLength={2} />}</Field>
        <Field label="Dirección" hint="Si la dejas vacía se crea a partir del nombre.">{(p) => <Input {...p} name="slug" defaultValue={i?.slug} />}</Field>
        <Field label="Descripción" hint="Se muestra en la página de la categoría y en buscadores.">{(p) => <Textarea {...p} name="description" defaultValue={i?.description} maxLength={300} />}</Field>
        <Button type="submit" disabled={pending}>Guardar</Button>
      </form>
    </Dialog>
  );
}
