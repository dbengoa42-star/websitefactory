import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { register, signupOpen } from "@/actions/auth";
import { AuthForm } from "@/components/auth-form";
import { getSession } from "@/server/auth";

export const metadata: Metadata = { title: "Crear cuenta" };
export default async function Page() {
  if (await getSession()) redirect("/");
  if (!(await signupOpen())) redirect("/login");
  return (
    <>
      <h1 className="mb-1 text-xl font-semibold">Crea tu cuenta</h1>
      <p className="mb-6 text-muted-foreground">Serás propietario del espacio de trabajo y podrás invitar a tu equipo.</p>
      <AuthForm action={register} fields={["name", "email", "new-password"]} submit="Crear cuenta" />
      <p className="mt-6 text-muted-foreground">¿Ya tienes cuenta? <Link href="/login" className="text-info hover:underline">Entrar</Link></p>
    </>
  );
}
