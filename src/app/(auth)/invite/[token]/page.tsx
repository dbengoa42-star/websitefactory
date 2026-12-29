import type { Metadata } from "next";
import { acceptInvite } from "@/actions/auth";
import { AuthForm } from "@/components/auth-form";
import { ROLES } from "@/lib/options";
import { sha256 } from "@/server/crypto";
import { db } from "@/server/db";

export const metadata: Metadata = { title: "Invitación" };
export default async function Page({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const i = await db.invite.findUnique({ where: { tokenHash: sha256(token) }, include: { workspace: { select: { name: true } } } });
  if (!i || i.acceptedAt || i.expiresAt < new Date()) return <h1 className="text-xl font-semibold">Esta invitación no es válida o ha caducado</h1>;
  const exists = await db.user.count({ where: { email: i.email } });
  return (
    <>
      <h1 className="mb-1 text-xl font-semibold">Únete a {i.workspace.name}</h1>
      <p className="mb-6 text-muted-foreground">Entrarás como {ROLES[i.role]!.toLowerCase()} con {i.email}.</p>
      <AuthForm action={acceptInvite.bind(null, token)} fields={exists ? ["password"] : ["name", "new-password"]} submit="Aceptar invitación" />
    </>
  );
}
