"use client";
import { useRef } from "react";
import { connect, disconnect } from "@/actions/workspace";
import { ActionButton } from "./action-button";
import { Button } from "./ui/button";
import { Field, Input } from "./ui/form";
import { useAction } from "./use-action";

type Provider = "ANTHROPIC" | "GOOGLE" | "VERCEL" | "DATAFORSEO" | "PEXELS" | "GEMINI";
export function ConnectForm({ provider, fields }: { provider: Exclude<Provider, "GOOGLE">; fields: { name: string; label: string; hint?: string; secret?: boolean; optional?: boolean }[] }) {
  const { pending, run } = useAction();
  const ref = useRef<HTMLFormElement>(null);
  return (
    <form ref={ref} className="flex flex-wrap items-end gap-4" onSubmit={(e) => { e.preventDefault(); const f = Object.fromEntries(new FormData(e.currentTarget)); run(() => connect({ provider, ...f } as Parameters<typeof connect>[0]), { success: "Credenciales comprobadas y guardadas", onOk: () => ref.current?.reset() }); }}>
      {fields.map((x) => <Field key={x.name} label={x.label} hint={x.hint} className="w-72 max-w-full">{(p) => <Input {...p} name={x.name} type={x.secret ? "password" : "text"} autoComplete="off" required={!x.optional} />}</Field>)}
      <Button type="submit" variant="outline" disabled={pending}>{pending ? "Comprobando" : "Guardar"}</Button>
    </form>
  );
}
export const Disconnect = ({ provider }: { provider: Provider }) => <ActionButton variant="outline" size="sm" action={() => disconnect({ provider })} success="Credenciales borradas" confirm={{ title: "Desconectar", text: "Se borrarán las credenciales guardadas. Las webs publicadas siguen funcionando.", label: "Desconectar" }}>Desconectar</ActionButton>;
