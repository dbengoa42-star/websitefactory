"use client";
import { LoaderCircle } from "lucide-react";
import { useRef, useState } from "react";
import { findImages, type addContentImage } from "@/actions/content";
import { cn } from "@/lib/utils";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";
import { Field, Input, Textarea } from "./ui/form";
import { useAction } from "./use-action";

export type PhotoSources = { pexels: boolean; ai: boolean };
export type ImageChoice = Parameters<typeof addContentImage>[0]["choice"];
type Hit = { provider: "commons" | "pexels"; title: string; thumb: string; url: string; pageUrl: string; license: string; attribution: string };
type Tab = "pexels" | "commons" | "ai" | "upload";

/** Elige una imagen: fotos libres, generada con IA o archivo propio. */
export function ImagePicker({ open, onOpenChange, siteId, photos, query, pending, onPick }: { open: boolean; onOpenChange: (o: boolean) => void; siteId: string; photos: PhotoSources; query: string; pending: boolean; onPick: (c: ImageChoice) => void }) {
  const [tab, setTab] = useState<Tab>(photos.pexels ? "pexels" : "commons");
  const [hits, setHits] = useState<Hit[] | null>(null);
  const search = useAction(), file = useRef<HTMLInputElement>(null);
  const tabs: [Tab, string][] = [...(photos.pexels ? [["pexels", "Pexels"] as [Tab, string]] : []), ["commons", "Wikimedia Commons"], ["ai", "Generar con IA"], ["upload", "Subir archivo"]];
  const off = pending || search.pending;
  return (
    <Dialog wide open={open} onOpenChange={onOpenChange} title="Elegir imagen" description="Las fotos libres permiten uso comercial y se publican con su autor.">
      <div role="group" aria-label="Origen de la imagen" className="flex flex-wrap gap-1">
        {tabs.map(([k, label]) => <Button key={k} size="sm" variant="ghost" aria-pressed={tab === k} className={cn(tab === k && "bg-accent")} disabled={off} onClick={() => { setTab(k); setHits(null); }}>{label}</Button>)}
      </div>
      {(tab === "pexels" || tab === "commons") && <>
        <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); const q = String(new FormData(e.currentTarget).get("q")); search.run(() => findImages({ siteId, provider: tab, query: q }), { onOk: setHits }); }}><Input name="q" aria-label="Qué buscar" defaultValue={query} /><Button type="submit" disabled={off}>{search.pending && <LoaderCircle className="animate-spin" />}Buscar</Button></form>
        {hits && (hits.length ? <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3">{hits.map(({ thumb, ...h }) => <li key={h.pageUrl} className="min-w-0"><button type="button" disabled={off} className="grid w-full gap-1 text-left disabled:opacity-60" onClick={() => onPick({ source: "free", ...h, title: h.title.slice(0, 500), license: h.license.slice(0, 100), attribution: h.attribution.slice(0, 300) })}>{/* eslint-disable-next-line @next/next/no-img-element */}<img src={thumb} alt="" loading="lazy" className="aspect-[3/2] w-full rounded-md object-cover" /><span className="truncate text-[13px]">{h.title}</span></button><a href={h.pageUrl} target="_blank" rel="noopener noreferrer" className="block truncate text-xs text-muted-foreground hover:underline">{h.attribution} ({h.license})</a></li>)}</ul> : <p className="text-muted-foreground">Sin resultados. Prueba con menos palabras o en inglés.</p>)}
      </>}
      {tab === "ai" && (photos.ai ? (
        <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); e.stopPropagation(); onPick({ source: "ai", prompt: String(new FormData(e.currentTarget).get("prompt")) }); }}>
          <Field label="Qué debe verse en la foto" hint="Describe la escena. La imagen no es de un hecho real y la web lo indica al pie.">{(p) => <Textarea {...p} name="prompt" required minLength={5} maxLength={1000} placeholder="Manos plantando albahaca en una maceta de barro, en un balcón soleado" />}</Field>
          <div className="flex items-center gap-3"><Button type="submit" disabled={off}>{pending && <LoaderCircle className="animate-spin" />}{pending ? "Generando" : "Generar foto"}</Button><span className="text-[13px] text-muted-foreground">Unos 0,07 USD en tu cuenta de Google.</span></div>
        </form>
      ) : <p className="text-muted-foreground">Para generar fotografías, un administrador debe conectar Gemini en <a href="/integrations" className="text-info hover:underline">Integraciones</a>. Es un servicio de pago de Google.</p>)}
      {tab === "upload" && <div className="grid gap-2">
        <input ref={file} type="file" accept="image/jpeg,image/png,image/webp" hidden aria-label="Archivo de imagen" onChange={(e) => { const f = e.target.files?.[0]; e.target.value = ""; if (f) onPick({ source: "upload", file: f }); }} />
        <div><Button variant="outline" disabled={off} onClick={() => file.current?.click()}>Elegir archivo</Button></div>
        <p className="text-[13px] text-muted-foreground">JPG, PNG o WebP de hasta 4 MB. Usa solo imágenes tuyas o con permiso.</p>
      </div>}
    </Dialog>
  );
}
