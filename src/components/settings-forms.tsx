"use client";
import { useState } from "react";
import { invite, setMember, updateWorkspace } from "@/actions/workspace";
import { AI_MODELS, ROLES } from "@/lib/options";
import { ActionButton } from "./action-button";
import { Options } from "./options";
import { Button } from "./ui/button";
import { Field, Input, Select } from "./ui/form";
import { useAction } from "./use-action";

type R = "ADMIN" | "EDITOR" | "VIEWER";
export function WorkspaceForm({ initial: i, disabled }: { disabled: boolean; initial: { name: string; aiModel: string; monthlyAiBudgetUsd: number; dailyArticleLimit: number } }) {
  const { pending, run } = useAction();
  return (
    <form onSubmit={(e) => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>; run(() => updateWorkspace({ name: f.name!, aiModel: f.aiModel!, monthlyAiBudgetUsd: f.monthlyAiBudgetUsd, dailyArticleLimit: f.dailyArticleLimit }), { success: "Ajustes guardados" }); }}>
      <fieldset disabled={disabled} className="grid gap-5 sm:grid-cols-2">
        <Field label="Nombre">{(p) => <Input {...p} name="name" defaultValue={i.name} required />}</Field>
        <Field label="Modelo de IA">{(p) => <Select {...p} name="aiModel" defaultValue={i.aiModel}><Options of={AI_MODELS} /></Select>}</Field>
        <Field label="Tope mensual de IA (USD)" hint="Al llegar al tope se detienen las llamadas hasta el mes siguiente.">{(p) => <Input {...p} name="monthlyAiBudgetUsd" type="number" min={0} step="0.01" defaultValue={i.monthlyAiBudgetUsd} />}</Field>
        <Field label="Artículos generados cada 24 horas" hint="Máximo entre todas las webs.">{(p) => <Input {...p} name="dailyArticleLimit" type="number" min={0} max={1000} defaultValue={i.dailyArticleLimit} />}</Field>
        <div><Button type="submit" disabled={pending}>Guardar</Button></div>
      </fieldset>
    </form>
  );
}
export function MemberControls({ id, role }: { id: string; role: string }) {
  const { pending, run } = useAction();
  const { OWNER: _, ...roles } = ROLES;
  return (
    <div className="flex gap-2">
      <Select aria-label="Rol" className="w-40" value={role} disabled={pending} onChange={(e) => run(() => setMember({ membershipId: id, role: e.target.value as R }), { success: "Rol cambiado" })}><Options of={roles} /></Select>
      <ActionButton variant="danger" action={() => setMember({ membershipId: id, role: null })} success="Miembro retirado" confirm={{ title: "Retirar del equipo", text: "Perderá el acceso de inmediato.", label: "Retirar" }}>Retirar</ActionButton>
    </div>
  );
}
export function InviteForm({ owner }: { owner: boolean }) {
  const { pending, run } = useAction();
  const [url, setUrl] = useState("");
  return (
    <div className="grid gap-4">
      <form className="flex flex-wrap items-end gap-4" onSubmit={(e) => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.currentTarget)) as Record<string, string>; run(() => invite({ email: f.email!, role: f.role as R }), { onOk: (d) => setUrl(d.url) }); }}>
        <Field label="Invitar por email" className="w-72 max-w-full">{(p) => <Input {...p} name="email" type="email" required />}</Field>
        <Field label="Rol">{(p) => <Select {...p} name="role" defaultValue="EDITOR">{owner && <option value="ADMIN">Administrador</option>}<option value="EDITOR">Editor</option><option value="VIEWER">Lector</option></Select>}</Field>
        <Button type="submit" variant="outline" disabled={pending}>Crear invitación</Button>
      </form>
      {url && <Field label="Enlace de invitación" hint="Cópialo y envíalo tú. Solo se muestra ahora y caduca en siete días.">{(p) => <Input {...p} readOnly value={url} onFocus={(e) => e.target.select()} />}</Field>}
    </div>
  );
}
