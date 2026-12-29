"use client";
import { useState } from "react";
import { setFeaturedImage } from "@/actions/content";
import { ImagePicker, type ImageChoice, type PhotoSources } from "./image-picker";
import { Button } from "./ui/button";
import { useAction } from "./use-action";

export function FeaturedImage({ siteId, articleId, image, query, disabled, photos, onAlt }: { siteId: string; articleId: string; image: { origin: string; src: string; license: string | null; attribution: string | null; sourceUrl: string | null } | null; query: string; disabled: boolean; photos: PhotoSources; onAlt: (alt: string) => void }) {
  const [open, setOpen] = useState(false);
  const { pending, run } = useAction();
  const apply = (choice: ImageChoice | null) => run(() => setFeaturedImage({ siteId, articleId, choice }), { success: "Imagen actualizada", onOk: (r) => { onAlt(r.alt); setOpen(false); } });
  return (
    <div className="grid gap-3">
      {image && <figure>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={image.src} alt="" className="w-full rounded-md" />{image.origin === "AI" ? <figcaption className="mt-1 text-[13px] text-muted-foreground">Generada con IA. La web lo indica al pie.</figcaption> : image.license && <figcaption className="mt-1 text-[13px] text-muted-foreground">{image.attribution}. {image.sourceUrl ? <a href={image.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-info hover:underline">{image.license}</a> : image.license}</figcaption>}</figure>}
      {!disabled && <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" disabled={pending} onClick={() => setOpen(true)}>{image ? "Cambiar imagen" : "Elegir imagen"}</Button>
        <Button size="sm" variant="outline" disabled={pending} onClick={() => apply({ source: "illustration" })}>Crear ilustración</Button>
        {image && <Button size="sm" variant="ghost" disabled={pending} onClick={() => apply(null)}>Quitar</Button>}
        <ImagePicker open={open} onOpenChange={setOpen} siteId={siteId} photos={photos} query={query} pending={pending} onPick={apply} />
      </div>}
    </div>
  );
}
