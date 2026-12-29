"use client";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { toast } from "sonner";

type Result<T> = { ok: true; data: T } | { ok: false; error: string };

/** Ejecuta una acción del servidor, avisa del resultado y refresca los datos. */
export function useAction() {
  const router = useRouter();
  const [pending, start] = useTransition();
  function run<T>(fn: () => Promise<Result<T>>, opts: { success?: string | ((d: T) => string | null); onOk?: (d: T) => void } = {}) {
    start(async () => {
      const r = await fn().catch((): Result<T> => ({ ok: false, error: "No se ha podido completar. Comprueba la conexión." }));
      if (!r.ok) return void toast.error(r.error);
      const msg = typeof opts.success === "function" ? opts.success(r.data) : opts.success;
      if (msg) toast.success(msg);
      opts.onOk?.(r.data);
      router.refresh();
    });
  }
  return { pending, run };
}
