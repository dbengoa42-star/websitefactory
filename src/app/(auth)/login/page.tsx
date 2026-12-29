import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { login, signupOpen } from "@/actions/auth";
import { AuthForm } from "@/components/auth-form";
import { getSession } from "@/server/auth";
import { db } from "@/server/db";

export const metadata: Metadata = { title: "Entrar" };
export default async function Page() {
  if (await getSession()) redirect("/");
  if ((await db.user.count()) === 0) redirect("/register");
  return (
    <>
      <h1 className="mb-6 text-xl font-semibold">Entra en tu cuenta</h1>
      <AuthForm action={login} fields={["email", "password"]} submit="Entrar" />
      {(await signupOpen()) && <p className="mt-6 text-muted-foreground">¿No tienes cuenta? <Link href="/register" className="text-info hover:underline">Crear una</Link></p>}
    </>
  );
}
