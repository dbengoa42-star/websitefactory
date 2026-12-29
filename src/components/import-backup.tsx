"use client";
import { useRouter } from "next/navigation";
import { useRef } from "react";
import { importBackup } from "@/actions/sites";
import { Button } from "./ui/button";
import { useAction } from "./use-action";

export function ImportBackup() {
  const ref = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const { pending, run } = useAction();
  return (
    <>
      <input ref={ref} type="file" accept=".gz" hidden aria-label="Copia de seguridad" onChange={(e) => { const file = e.target.files?.[0]; e.target.value = ""; if (file) run(() => importBackup({ file }), { success: "Copia importada como web nueva", onOk: (d) => router.push(`/sites/${d.id}`) }); }} />
      <Button variant="outline" disabled={pending} onClick={() => ref.current?.click()}>Importar copia</Button>
    </>
  );
}
