"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { generateArticle, publishArticleAction, resolveDraft, restoreRevision, reviewDecision, saveArticle } from "@/actions/content";
import { ARTICLE_STATUS, INTENTS } from "@/lib/options";
import type { Faq, ReviewNotes, Sources } from "@/lib/site-config";
import { countWords, formatDate } from "@/lib/utils";
import { ActionButton } from "./action-button";
import { Checklist } from "./checklist";
import type { PhotoSources } from "./image-picker";
import { FeaturedImage } from "./featured-image";
import { Notice } from "./notice";
import { Options } from "./options";
import { RichEditor } from "./rich-editor";
import { Badge, ScoreBadge, StatusBadge } from "./ui/badge";
import { Button } from "./ui/button";
import { Card, CardBody, CardHeader } from "./ui/card";
import { Dialog } from "./ui/dialog";
import { Field, Input, Select, Textarea } from "./ui/form";
import { useAction } from "./use-action";
import { useUnsaved } from "./use-unsaved";

type Intent = "INFORMATIONAL" | "COMMERCIAL" | "TRANSACTIONAL" | "NAVIGATIONAL";
type Data = { title: string; slug: string; primaryKeyword: string; secondaryKeywords: string[]; intent: Intent; metaTitle: string; metaDescription: string; excerpt: string; contentHtml: string; faq: Faq; sources: Sources; brief: string; categoryId: string | null; featuredAlt: string; authorName: string; plannedFor: string | null };
type Props = {
  photos: PhotoSources;
  siteId: string; articleId: string; canEdit: boolean; ai: boolean; working: boolean; status: string; preview: string; siteLive: boolean; publishedAt: string | null; aiGenerated: boolean;
  categories: { id: string; name: string }[]; initial: Data; image: { origin: string; src: string; license: string | null; attribution: string | null; sourceUrl: string | null } | null;
  score: { score: number; checks: { id: string; label: string; ok: boolean; hint: string }[] } | null; blockers: string[]; notes: ReviewNotes;
  draft: { title: string; contentHtml: string; reviewNotes: ReviewNotes } | null; revisions: { id: string; reason: string; at: string }[];
};
const SEV = { alta: "bad", media: "warn", baja: "neutral" } as const;
const Notes = ({ items }: { items: ReviewNotes }) => <ul className="grid gap-4">{items.map((n, i) => <li key={i} className="grid gap-1"><p><Badge tone={SEV[n.severity]}>{n.severity}</Badge> {n.problem}</p>{n.quote && <blockquote className="border-l-2 pl-3 text-[13px] text-muted-foreground">{n.quote}</blockquote>}<p className="text-[13px]">{n.suggestion}</p></li>)}</ul>;

export function ArticleEditor(p: Props) {
  const [d, setD] = useState(p.initial), [dirty, setDirty] = useState(false);
  const { pending, run } = useAction();
  const router = useRouter();
  useUnsaved(dirty);
  const set = (x: Partial<Data>) => { setD((o) => ({ ...o, ...x })); setDirty(true); };
  const ref = { siteId: p.siteId, articleId: p.articleId };
  const off = !p.canEdit || p.working;
  const has = !!d.contentHtml;
  const save = () => run(() => saveArticle({ ...ref, ...d, secondaryKeywords: d.secondaryKeywords.map((x) => x.trim()).filter(Boolean) }), {
    success: (r) => (r.republish ? "Guardado. Publica los cambios para verlos en la web." : r.status !== p.status && r.status === "IN_REVIEW" ? "Guardado. Vuelve a quedar en revisión." : "Guardado"),
    onOk: () => setDirty(false),
  });
  const decide = (decision: "approve" | "changes" | "archive" | "restore") => () => reviewDecision({ ...ref, decision });
  const guard = dirty ? { disabled: true, title: "Guarda los cambios primero" } : {};
  const gen = <ActionButton variant="outline" {...guard} disabled={dirty || p.working} action={() => generateArticle(ref)} success="Generando. Puedes salir de esta pantalla." confirm={has ? { title: p.status === "PUBLISHED" || p.status === "APPROVED" || p.status === "SCHEDULED" ? "Actualizar con IA" : "Volver a generar", text: ["PUBLISHED", "APPROVED", "SCHEDULED"].includes(p.status) ? "La IA busca información reciente y prepara una propuesta. El artículo no cambia hasta que la aceptes." : "Sustituye el texto actual. La versión anterior queda en el historial.", label: "Continuar" } : undefined}>{has ? (["PUBLISHED", "APPROVED", "SCHEDULED"].includes(p.status) ? "Actualizar con IA" : "Volver a generar") : "Generar borrador con IA"}</ActionButton>;

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[1fr_21rem]">
      <div className="grid min-w-0 gap-6">
        {p.working && <Notice><p className="font-medium">La IA está trabajando en este artículo</p><p>Busca fuentes, redacta y hace una revisión. Suele tardar unos minutos.</p></Notice>}
        {p.draft && <Notice tone="warn"><p className="font-medium">Hay una actualización propuesta por la IA</p><p>La versión publicada no cambia hasta que la aceptes.</p>
          {p.canEdit && <div className="mt-2 flex flex-wrap gap-2"><Dialog wide trigger={<Button size="sm">Revisar propuesta</Button>} title={p.draft.title} description={`${countWords(p.draft.contentHtml)} palabras. Ahora tiene ${countWords(p.initial.contentHtml)}.`}><div className="grid gap-6">{p.draft.reviewNotes.length > 0 && <Notes items={p.draft.reviewNotes} />}<div className="prose-editor border-t pt-4" dangerouslySetInnerHTML={{ __html: p.draft.contentHtml }} /><div className="flex justify-end gap-2"><ActionButton variant="outline" action={() => resolveDraft({ ...ref, accept: false })} success="Propuesta descartada">Descartar</ActionButton><ActionButton action={() => resolveDraft({ ...ref, accept: true })} success="Artículo actualizado">Aceptar</ActionButton></div></div></Dialog></div>}</Notice>}
        <fieldset disabled={off} className="grid gap-4">
          <Input aria-label="Título" value={d.title} onChange={(e) => set({ title: e.target.value })} className="h-12 text-lg font-semibold" />
          <Textarea aria-label="Entradilla" placeholder="Entradilla: una o dos frases" value={d.excerpt} onChange={(e) => set({ excerpt: e.target.value })} className="min-h-16" />
        </fieldset>
        {!has && p.canEdit && !p.working && p.ai && <Card><CardBody className="grid gap-4"><Field label="Indicaciones para la IA" hint="Qué debe responder y qué experiencia o datos propios quieres aportar. Es lo que más diferencia el artículo.">{(x) => <Textarea {...x} value={d.brief} onChange={(e) => set({ brief: e.target.value })} className="min-h-28" />}</Field><div className="flex flex-wrap gap-2">{dirty && <Button onClick={save} disabled={pending}>Guardar indicaciones</Button>}{gen}</div></CardBody></Card>}
        <RichEditor siteId={p.siteId} photos={p.photos} query={d.primaryKeyword || d.title} value={p.initial.contentHtml} onChange={(contentHtml) => set({ contentHtml })} preview={p.preview} disabled={off} />
        <Card><CardHeader title="Preguntas frecuentes" /><CardBody><fieldset disabled={off} className="grid gap-4">
          {d.faq.map((f, i) => { const up = (x: Partial<Faq[number]>) => set({ faq: d.faq.map((y, j) => (j === i ? { ...y, ...x } : y)) }); return <div key={i} className="grid gap-2 border-b pb-4"><Input aria-label={`Pregunta ${i + 1}`} value={f.question} onChange={(e) => up({ question: e.target.value })} className="font-medium" /><Textarea aria-label={`Respuesta ${i + 1}`} value={f.answer} onChange={(e) => up({ answer: e.target.value })} />{!off && <div><Button size="sm" variant="ghost" onClick={() => set({ faq: d.faq.filter((_, j) => j !== i) })}>Quitar</Button></div>}</div>; })}
          {!off && <div><Button size="sm" variant="outline" onClick={() => set({ faq: [...d.faq, { question: "", answer: "" }] })}>Añadir pregunta</Button></div>}
        </fieldset></CardBody></Card>
        <Card><CardHeader title="Fuentes" description="Se muestran al final del artículo. Comprueba que respaldan lo que se afirma." /><CardBody><fieldset disabled={off} className="grid gap-3">
          {d.sources.map((x, i) => { const up = (v: Partial<Sources[number]>) => set({ sources: d.sources.map((y, j) => (j === i ? { ...y, ...v } : y)) }); return <div key={i} className="flex flex-wrap items-center gap-2"><Input aria-label={`Título de la fuente ${i + 1}`} className="min-w-40 flex-1" value={x.title} onChange={(e) => up({ title: e.target.value })} /><Input aria-label={`URL de la fuente ${i + 1}`} className="min-w-40 flex-1" value={x.url} onChange={(e) => up({ url: e.target.value })} />{/^https?:\/\//.test(x.url) && <a href={x.url} target="_blank" rel="noopener noreferrer" className="text-[13px] text-info hover:underline">Abrir</a>}{!off && <Button size="sm" variant="ghost" onClick={() => set({ sources: d.sources.filter((_, j) => j !== i) })}>Quitar</Button>}</div>; })}
          {!off && <div><Button size="sm" variant="outline" onClick={() => set({ sources: [...d.sources, { title: "", url: "https://" }] })}>Añadir fuente</Button></div>}
        </fieldset></CardBody></Card>
      </div>

      <div className="grid gap-6">
        <Card className="lg:sticky lg:top-6 lg:z-10"><CardBody className="grid gap-4">
          <div className="flex items-center justify-between"><StatusBadge status={p.status} labels={ARTICLE_STATUS} /><a href={`${p.preview}/${p.initial.slug}`} target="_blank" rel="noopener" className="text-[13px] text-info hover:underline">Vista previa</a></div>
          {p.status === "SCHEDULED" && <p className="text-[13px] text-muted-foreground">Se publicará: {formatDate(p.publishedAt, true)}</p>}
          {p.canEdit && <>
            <Button onClick={save} disabled={off || pending || !dirty}>{dirty ? "Guardar cambios" : "Guardado"}</Button>
            {["IN_REVIEW", "CHANGES_REQUESTED", "IDEA"].includes(p.status) && has && <>
              {p.blockers.length > 0 && <Notice tone="bad"><p className="font-medium">No se puede aprobar todavía</p>{p.blockers.map((b) => <p key={b} className="text-[13px]">{b}</p>)}</Notice>}
              <ActionButton {...guard} disabled={dirty || p.working || p.blockers.length > 0} action={decide("approve")} success="Artículo aprobado" confirm={{ title: "Aprobar el artículo", text: p.aiGenerated ? "Confirma que has leído el texto completo y comprobado los datos y las fuentes. La IA puede equivocarse." : "Quedará listo para publicarse.", label: "Aprobar" }}>Aprobar</ActionButton>
              {p.status === "IN_REVIEW" && <ActionButton variant="outline" disabled={p.working} action={decide("changes")} success="Marcado con cambios pendientes">Pedir cambios</ActionButton>}
            </>}
            {(p.status === "APPROVED" || p.status === "SCHEDULED") && <>
              <ActionButton {...guard} action={() => publishArticleAction({ ...ref, when: null })} success={p.siteLive ? "Publicando. Estará en la web en unos segundos." : "Listo. Saldrá cuando publiques la web."}>Publicar ahora</ActionButton>
              <Schedule siteId={p.siteId} articleId={p.articleId} disabled={dirty} />
            </>}
            {p.status === "PUBLISHED" && p.siteLive && <ActionButton variant="outline" {...guard} action={() => publishArticleAction({ ...ref, when: null })} success="Publicando los cambios">Publicar cambios</ActionButton>}
            {has && p.ai && gen}
            {p.status === "ARCHIVED" ? <ActionButton variant="outline" action={decide("restore")} success="Artículo recuperado">Recuperar</ActionButton> : !p.working && <ActionButton variant="ghost" action={decide("archive")} success="Artículo archivado" confirm={{ title: "Archivar", text: p.status === "PUBLISHED" ? "Se retira de la web en la próxima publicación, que empieza ahora." : "Deja de aparecer en el calendario. Puedes recuperarlo.", label: "Archivar" }}>Archivar</ActionButton>}
          </>}
        </CardBody></Card>
        {p.notes.length > 0 && <Card><CardHeader title="Revisión asistida" description="Avisos de la IA sobre su propio texto. No sustituyen tu lectura." /><CardBody><Notes items={p.notes} /></CardBody></Card>}
        {p.score && <Card><CardHeader title="SEO Score" description="Del texto guardado."><ScoreBadge score={p.score.score} /></CardHeader><CardBody><Checklist items={[...p.score.checks].sort((a, b) => Number(a.ok) - Number(b.ok))} /></CardBody></Card>}
        <Card><CardHeader title="Imagen destacada" /><CardBody className="grid gap-4"><FeaturedImage photos={p.photos} siteId={p.siteId} articleId={p.articleId} image={p.image} query={d.primaryKeyword || d.title} disabled={off} onAlt={(featuredAlt) => setD((o) => ({ ...o, featuredAlt }))} />{p.image && <Field label="Texto alternativo">{(x) => <Input {...x} disabled={off} value={d.featuredAlt} onChange={(e) => set({ featuredAlt: e.target.value })} />}</Field>}</CardBody></Card>
        <Card><CardHeader title="Buscadores" /><CardBody><fieldset disabled={off} className="grid gap-4">
          <Field label="Búsqueda principal">{(x) => <Input {...x} value={d.primaryKeyword} onChange={(e) => set({ primaryKeyword: e.target.value })} />}</Field>
          <Field label="Búsquedas secundarias" hint="Separadas por comas">{(x) => <Input {...x} defaultValue={d.secondaryKeywords.join(", ")} onChange={(e) => set({ secondaryKeywords: e.target.value.split(",") })} />}</Field>
          <Field label="Intención">{(x) => <Select {...x} value={d.intent} onChange={(e) => set({ intent: e.target.value as Intent })}><Options of={INTENTS} /></Select>}</Field>
          <Field label="Meta title" hint={`${d.metaTitle.length} de 60 caracteres`}>{(x) => <Input {...x} value={d.metaTitle} onChange={(e) => set({ metaTitle: e.target.value })} />}</Field>
          <Field label="Meta description" hint={`${d.metaDescription.length} de 160 caracteres`}>{(x) => <Textarea {...x} value={d.metaDescription} onChange={(e) => set({ metaDescription: e.target.value })} />}</Field>
          <Field label="Dirección" hint={p.status === "PUBLISHED" ? "Si la cambias se crea una redirección 301." : undefined}>{(x) => <Input {...x} value={d.slug} onChange={(e) => set({ slug: e.target.value })} />}</Field>
        </fieldset></CardBody></Card>
        <Card><CardHeader title="Organización" /><CardBody><fieldset disabled={off} className="grid gap-4">
          <Field label="Categoría">{(x) => <Select {...x} value={d.categoryId ?? ""} onChange={(e) => set({ categoryId: e.target.value || null })}><option value="">Sin categoría</option>{p.categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select>}</Field>
          <Field label="Autor" hint="Una persona real. Si lo dejas vacío firma la web.">{(x) => <Input {...x} value={d.authorName} onChange={(e) => set({ authorName: e.target.value })} />}</Field>
          <Field label="Fecha prevista">{(x) => <Input {...x} type="date" value={d.plannedFor ?? ""} onChange={(e) => set({ plannedFor: e.target.value || null })} />}</Field>
          {has && <Field label="Indicaciones para la IA">{(x) => <Textarea {...x} value={d.brief} onChange={(e) => set({ brief: e.target.value })} />}</Field>}
        </fieldset></CardBody></Card>
        {p.revisions.length > 0 && <Card><CardHeader title="Historial" /><CardBody><ul className="grid gap-3">{p.revisions.map((r) => <li key={r.id} className="flex items-center justify-between gap-2"><div><p>{r.reason}</p><p className="text-[13px] text-muted-foreground">{formatDate(r.at, true)}</p></div>{!off && <ActionButton size="sm" variant="ghost" action={async () => { const x = await restoreRevision({ ...ref, revisionId: r.id }); if (x.ok) { toast.success("Versión recuperada"); router.refresh(); } return x; }} confirm={{ title: "Recuperar esta versión", text: "El texto actual se guarda en el historial.", label: "Recuperar" }}>Recuperar</ActionButton>}</li>)}</ul></CardBody></Card>}
      </div>
    </div>
  );
}

function Schedule({ siteId, articleId, disabled }: { siteId: string; articleId: string; disabled: boolean }) {
  const [open, setOpen] = useState(false);
  const { pending, run } = useAction();
  return (
    <Dialog open={open} onOpenChange={setOpen} trigger={<Button variant="outline" disabled={disabled}>Programar</Button>} title="Programar publicación">
      <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); const v = String(new FormData(e.currentTarget).get("when")); run(() => publishArticleAction({ siteId, articleId, when: new Date(v) }), { success: "Publicación programada", onOk: () => setOpen(false) }); }}>
        <Field label="Fecha y hora" hint="En tu zona horaria.">{(x) => <Input {...x} name="when" type="datetime-local" required />}</Field><Button type="submit" disabled={pending}>Programar</Button>
      </form>
    </Dialog>
  );
}
