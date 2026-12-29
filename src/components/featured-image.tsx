"use client";
import { useRef, useState } from "react";
import { findImages, setFeaturedImage } from "@/actions/content";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";
import { Input } from "./ui/form";
import { useAction } from "./use-action";

type Hit = { title: string; thumb: string; url: string; pageUrl: string; license: string; attribution: string };
export function FeaturedImage({ siteId, articleId, image, query, disabled, onAlt }: { siteId: string; articleId: string; image: { src: string; license: string | null; attribution: string | null; sourceUrl: string | null } | null; query: string; disabled: boolean; onAlt: (alt: string) => void }) {
  const file = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false), [hits, setHits] = useState<Hit[] | null>(null);
  const { pending, run } = useAction();
  const apply = (d: Record<string, unknown>) => run(() => setFeaturedImage({ siteId, articleId, ...d } as Parameters<typeof setFeaturedImage>[0]), { success: "Imagen actualizada", onOk: (r) => { onAlt(r.alt); setOpen(false); } });
  return (
    <div className="grid gap-3">
      {image && <figure>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={image.src} alt="" className="w-full rounded-md" />{image.license && <figcaption className="mt-1 text-[13px] text-muted-foreground">{image.attribution}. {image.sourceUrl ? <a href={image.sourceUrl} target="_blank" rel="noopener noreferrer" className="text-info hover:underline">{image.license}</a> : image.license}</figcaption>}</figure>}
      {!disabled && <div className="flex flex-wrap gap-2">
        <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" hidden aria-label="Imagen destacada" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) apply({ source: "upload", file: f }); }} />
        <Button size="sm" variant="outline" disabled={pending} onClick={() => file.current?.click()}>Subir</Button>
        <Dialog wide open={open} onOpenChange={setOpen} trigger={<Button size="sm" variant="outline" disabled={pending}>Buscar con licencia libre</Button>} title="Imágenes de Wikimedia Commons" description="Solo licencias que permiten uso comercial. La atribución se muestra en la web.">
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); const q = String(new FormData(e.currentTarget).get("q")); run(() => findImages({ query: q }), { onOk: setHits }); }}><Input name="q" aria-label="Qué buscar" defaultValue={query} /><Button type="submit" disabled={pending}>Buscar</Button></form>
          {hits && (hits.length ? <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">{hits.map((h) => <li key={h.pageUrl}><button type="button" disabled={pending} className="grid w-full gap-1 text-left" onClick={() => apply({ source: "commons", url: h.url, pageUrl: h.pageUrl, license: h.license, attribution: h.attribution, alt: h.title.slice(0, 200) })}>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={h.thumb} alt="" loading="lazy" className="aspect-[3/2] w-full rounded-md object-cover" /><span className="truncate text-[13px]">{h.title}</span><span className="text-xs text-muted-foreground">{h.license}</span></button></li>)}</ul> : <p className="text-muted-foreground">Sin resultados. Prueba con menos palabras o en inglés.</p>)}
        </Dialog>
        <Button size="sm" variant="outline" disabled={pending} onClick={() => apply({ source: "generated" })}>Crear ilustración</Button>
        {image && <Button size="sm" variant="ghost" disabled={pending} onClick={() => apply({ source: "none" })}>Quitar</Button>}
      </div>}
    </div>
  );
}
