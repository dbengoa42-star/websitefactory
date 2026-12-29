"use client";
import { useActionState } from "react";
import { Button } from "./ui/button";
import { Field, Input } from "./ui/form";

type State = { error?: string } | null;
export function AuthForm({ action, fields, submit }: { action: (s: State, f: FormData) => Promise<State>; fields: ("name" | "email" | "password" | "new-password")[]; submit: string }) {
  const [state, run, pending] = useActionState(action, null);
  return (
    <form action={run} className="grid gap-4">
      {fields.includes("name") && <Field label="Nombre">{(p) => <Input {...p} name="name" autoComplete="name" required minLength={2} />}</Field>}
      {fields.includes("email") && <Field label="Email">{(p) => <Input {...p} name="email" type="email" autoComplete="email" required />}</Field>}
      {fields.includes("password") && <Field label="Contraseña">{(p) => <Input {...p} name="password" type="password" autoComplete="current-password" required />}</Field>}
      {fields.includes("new-password") && <Field label="Contraseña" hint="Al menos 10 caracteres.">{(p) => <Input {...p} name="password" type="password" autoComplete="new-password" minLength={10} required />}</Field>}
      {state?.error && <p role="alert" className="rounded-md bg-bad-soft px-3 py-2 text-bad">{state.error}</p>}
      <Button type="submit" disabled={pending}>{submit}</Button>
    </form>
  );
}
