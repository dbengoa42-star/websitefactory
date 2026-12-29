"use client";
import { connectDomain, setTarget } from "@/actions/publishing";
import { cn } from "@/lib/utils";
import { Button } from "./ui/button";
import { Field, Input } from "./ui/form";
import { useAction } from "./use-action";

export function TargetForm({ siteId, target, vercel, disabled }: { siteId: string; target: "PLATFORM" | "VERCEL"; vercel: boolean; disabled: boolean }) {
  const { pending, run } = useAction();
  const opts = [["PLATFORM", "En esta plataforma", "Todas las webs desde el mismo despliegue. Lo más sencillo."], ["VERCEL", "En su propio proyecto de Vercel", vercel ? "Cada web, estática e independiente, en tu cuenta de Vercel." : "Conecta antes Vercel en Integraciones."]] as const;
  return (
    <fieldset disabled={disabled || pending} className="grid gap-3 sm:grid-cols-2"><legend className="sr-only">Alojamiento</legend>
      {opts.map(([v, label, help]) => <label key={v} className={cn("rounded-lg border p-4 focus-within:outline-2 focus-within:outline-ring", target === v ? "border-ring bg-info-soft" : "", (disabled || (v === "VERCEL" && !vercel)) && target !== v && "opacity-60")}><input type="radio" className="sr-only" name="target" checked={target === v} disabled={v === "VERCEL" && !vercel} onChange={() => run(() => setTarget({ siteId, target: v }), { success: "Alojamiento cambiado. Se aplica al publicar." })} /><span className="block font-medium">{label}</span><span className="text-[13px] text-muted-foreground">{help}</span></label>)}
    </fieldset>
  );
}
export function DomainForm({ siteId }: { siteId: string }) {
  const { pending, run } = useAction();
  return (
    <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); const el = e.currentTarget; run(() => connectDomain({ siteId, host: String(new FormData(el).get("host")) }), { success: "Dominio añadido", onOk: () => el.reset() }); }}>
      <Field label="Añadir dominio" className="w-72 max-w-full">{(p) => <Input {...p} name="host" placeholder="miweb.com" autoCapitalize="none" spellCheck={false} required />}</Field><Button type="submit" variant="outline" disabled={pending}>Añadir</Button>
    </form>
  );
}
