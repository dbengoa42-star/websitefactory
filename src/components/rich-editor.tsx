"use client";
import Image from "@tiptap/extension-image";
import { TableKit } from "@tiptap/extension-table";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Bold, Code, Heading2, Heading3, ImagePlus, Italic, Link2, List, ListOrdered, Quote, Redo2, Table as TableIcon, Undo2 } from "lucide-react";
import { useState } from "react";
import { addContentImage } from "@/actions/content";
import { cn } from "@/lib/utils";
import { ImagePicker, type PhotoSources } from "./image-picker";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";
import { Field, Input, Textarea } from "./ui/form";
import { useAction } from "./use-action";

/** En el panel las imágenes de la web se ven a través de la vista previa firmada. */
const show = (html: string, base: string) => html.replaceAll('src="/media/', `src="${base}/media/`);
const store = (html: string) => html.replace(/src="\/preview\/[^/"]+\/media\//g, 'src="/media/');

export function RichEditor({ siteId, value, onChange, preview, disabled, photos, query }: { siteId: string; photos: PhotoSources; query: string; value: string; onChange: (html: string) => void; preview: string; disabled?: boolean }) {
  const [source, setSource] = useState<string | null>(null);
  const editor = useEditor({
    immediatelyRender: false, editable: !disabled, content: show(value, preview),
    extensions: [StarterKit.configure({ heading: { levels: [2, 3, 4] }, underline: false, link: { openOnClick: false, protocols: ["https", "mailto"], isAllowedUri: (u, c) => /^\/(?!\/)/.test(u) || c.defaultValidate(u) } }), Image, TableKit.configure({ table: { resizable: false } })],
    editorProps: { attributes: { class: "prose-editor p-6", "aria-label": "Contenido", role: "textbox", "aria-multiline": "true" } },
    onUpdate: ({ editor: e }) => onChange(e.isEmpty ? "" : store(e.getHTML())),
  });
  const toggle = () => {
    if (source === null) return setSource(value);
    editor?.commands.setContent(show(source, preview), { emitUpdate: false });
    setSource(null);
  };
  return (
    <div className="rounded-lg border bg-card">
      {!disabled && <div className="sticky top-14 z-10 flex flex-wrap items-center gap-0.5 rounded-t-lg border-b bg-card p-1.5 lg:top-0">
        {editor && source === null && <Toolbar editor={editor} photos={photos} query={query} siteId={siteId} preview={preview} />}
        <Button size="sm" variant="ghost" className={cn("ml-auto", source !== null && "bg-accent")} aria-pressed={source !== null} onClick={toggle}><Code />HTML</Button>
      </div>}
      {source !== null ? <Textarea aria-label="Código HTML" className="min-h-[420px] rounded-none border-0 font-mono text-[13px]" value={source} onChange={(e) => { setSource(e.target.value); onChange(e.target.value); }} spellCheck={false} /> : <EditorContent editor={editor} />}
    </div>
  );
}

function Toolbar({ editor, siteId, preview, photos, query }: { editor: Editor; photos: PhotoSources; query: string; siteId: string; preview: string }) {
  const { pending, run } = useAction();
  const [picking, setPicking] = useState(false);
  const [link, setLink] = useState<string | null>(null), [img, setImg] = useState<{ src: string; alt: string } | null>(null);
  const st = useEditorState({ editor, selector: ({ editor: e }) => ({ bold: e.isActive("bold"), italic: e.isActive("italic"), h2: e.isActive("heading", { level: 2 }), h3: e.isActive("heading", { level: 3 }), ul: e.isActive("bulletList"), ol: e.isActive("orderedList"), quote: e.isActive("blockquote"), link: e.isActive("link"), table: e.isActive("table") }) });
  const c = () => editor.chain().focus();
  const T = ({ on, label, fn, icon: Icon }: { on?: boolean; label: string; fn: () => void; icon: typeof Bold }) => <Button size="icon" variant="ghost" title={label} aria-label={label} aria-pressed={on} className={cn("size-8", on && "bg-accent")} onClick={fn}><Icon /></Button>;
  return (
    <>
      {T({ label: "Encabezado", icon: Heading2, on: st.h2, fn: () => c().toggleHeading({ level: 2 }).run() })}
      {T({ label: "Subencabezado", icon: Heading3, on: st.h3, fn: () => c().toggleHeading({ level: 3 }).run() })}
      {T({ label: "Negrita", icon: Bold, on: st.bold, fn: () => c().toggleBold().run() })}
      {T({ label: "Cursiva", icon: Italic, on: st.italic, fn: () => c().toggleItalic().run() })}
      {T({ label: "Lista", icon: List, on: st.ul, fn: () => c().toggleBulletList().run() })}
      {T({ label: "Lista numerada", icon: ListOrdered, on: st.ol, fn: () => c().toggleOrderedList().run() })}
      {T({ label: "Cita", icon: Quote, on: st.quote, fn: () => c().toggleBlockquote().run() })}
      {T({ label: "Enlace", icon: Link2, on: st.link, fn: () => setLink((editor.getAttributes("link").href as string) ?? "") })}
      {T({ label: "Insertar tabla", icon: TableIcon, on: st.table, fn: () => c().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() })}
      {T({ label: "Insertar imagen", icon: ImagePlus, fn: () => setPicking(true) })}
      {T({ label: "Deshacer", icon: Undo2, fn: () => c().undo().run() })}
      {T({ label: "Rehacer", icon: Redo2, fn: () => c().redo().run() })}
      {st.table && <><Button size="sm" variant="ghost" onClick={() => c().addRowAfter().run()}>Añadir fila</Button><Button size="sm" variant="ghost" onClick={() => c().addColumnAfter().run()}>Añadir columna</Button><Button size="sm" variant="ghost" onClick={() => c().deleteRow().run()}>Quitar fila</Button><Button size="sm" variant="ghost" onClick={() => c().deleteColumn().run()}>Quitar columna</Button><Button size="sm" variant="ghost" onClick={() => c().deleteTable().run()}>Quitar tabla</Button></>}
      <ImagePicker open={picking} onOpenChange={setPicking} siteId={siteId} photos={photos} query={query} pending={pending} onPick={(choice) => run(() => addContentImage({ siteId, choice }), { onOk: (d) => { setPicking(false); setImg(d); } })} />
      <Dialog open={link !== null} onOpenChange={(o) => !o && setLink(null)} title="Enlace">
        <div className="grid gap-4"><Field label="Dirección" hint="Una ruta de esta web, como /mi-articulo, o una URL https.">{(p) => <Input {...p} value={link ?? ""} onChange={(e) => setLink(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); c().extendMarkRange("link").setLink({ href: link! }).run(); setLink(null); } }} />}</Field>
          <div className="flex justify-end gap-2">{st.link && <Button variant="outline" onClick={() => { c().extendMarkRange("link").unsetLink().run(); setLink(null); }}>Quitar enlace</Button>}<Button disabled={!link} onClick={() => { c().extendMarkRange("link").setLink({ href: link! }).run(); setLink(null); }}>Aplicar</Button></div></div>
      </Dialog>
      <Dialog open={!!img} onOpenChange={(o) => !o && setImg(null)} title="Describe la imagen" description="El texto alternativo ayuda a quien usa lector de pantalla y a los buscadores.">
        <div className="grid gap-4"><Field label="Texto alternativo">{(p) => <Input {...p} value={img?.alt ?? ""} onChange={(e) => setImg({ ...img!, alt: e.target.value })} />}</Field><div className="flex justify-end"><Button disabled={!img?.alt.trim()} onClick={() => { c().setImage({ src: `${preview}${img!.src}`, alt: img!.alt.trim() }).run(); setImg(null); }}>Insertar</Button></div></div>
      </Dialog>
    </>
  );
}
