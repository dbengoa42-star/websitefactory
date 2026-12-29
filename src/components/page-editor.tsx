"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { savePage } from "@/actions/sites";
import { Notice } from "./notice";
import type { PhotoSources } from "./image-picker";
import { RichEditor } from "./rich-editor";
import { Button } from "./ui/button";
import { Card, CardBody } from "./ui/card";
import { Field, Input, Textarea } from "./ui/form";
import { useAction } from "./use-action";
import { useUnsaved } from "./use-unsaved";

type P = { id?: string; type: string; title: string; slug: string; contentHtml: string; metaTitle: string; metaDescription: string };
export function PageEditor({ siteId, initial, disabled, preview, photos }: { siteId: string; photos: PhotoSources; initial: P; disabled: boolean; preview: string }) {
  const [d, setD] = useState(initial), [dirty, setDirty] = useState(false);
  const { pending, run } = useAction();
  const router = useRouter();
  useUnsaved(dirty);
  const set = (p: Partial<P>) => { setD((x) => ({ ...x, ...p })); setDirty(true); };
  const legal = ["PRIVACY", "COOKIES", "LEGAL"].includes(d.type);
  return (
    <form className="grid items-start gap-6 lg:grid-cols-[1fr_20rem]" onSubmit={(e) => { e.preventDefault(); const { type: _, ...rest } = d; run(() => savePage({ siteId, ...rest }), { success: "Página guardada", onOk: (r) => { setDirty(false); if (!d.id) router.replace(`/sites/${siteId}/pages/${r.id}`); } }); }}>
      <div className="grid gap-4">
        {legal && <Notice tone="warn"><p>Texto de partida. Revísalo para tu jurisdicción. Al cambiarlo habrá que confirmar otra vez la revisión en Legal y calidad.</p></Notice>}
        <Input aria-label="Título" placeholder="Título de la página" value={d.title} onChange={(e) => set({ title: e.target.value })} disabled={disabled} required className="h-12 text-lg font-semibold" />
        <RichEditor siteId={siteId} photos={photos} query={d.title} value={d.contentHtml} onChange={(contentHtml) => set({ contentHtml })} preview={preview} disabled={disabled} />
      </div>
      <Card className="lg:sticky lg:top-6"><CardBody><fieldset disabled={disabled} className="grid gap-4">
        <Button type="submit" disabled={pending || !dirty}>{dirty ? "Guardar" : "Guardado"}</Button>
        {d.type !== "HOME" && <Field label="Dirección">{(p) => <Input {...p} value={d.slug} onChange={(e) => set({ slug: e.target.value })} />}</Field>}
        <Field label="Meta title" hint={`${d.metaTitle.length} caracteres`}>{(p) => <Input {...p} value={d.metaTitle} onChange={(e) => set({ metaTitle: e.target.value })} />}</Field>
        <Field label="Meta description" hint={`${d.metaDescription.length} caracteres`}>{(p) => <Textarea {...p} value={d.metaDescription} onChange={(e) => set({ metaDescription: e.target.value })} />}</Field>
      </fieldset></CardBody></Card>
    </form>
  );
}
