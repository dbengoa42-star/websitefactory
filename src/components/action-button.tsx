"use client";
import { LoaderCircle } from "lucide-react";
import { useState, type ComponentProps, type ReactNode } from "react";
import { Button } from "./ui/button";
import { Dialog } from "./ui/dialog";
import { useAction } from "./use-action";

/** Botón ligado a una acción del servidor, con confirmación opcional. */
export function ActionButton({ action, success, confirm, children, ...p }: Omit<ComponentProps<typeof Button>, "onClick"> & { action: () => Promise<{ ok: true; data: unknown } | { ok: false; error: string }>; success?: string; confirm?: { title: string; text: string; label: string }; children: ReactNode }) {
  const { pending, run } = useAction();
  const [open, setOpen] = useState(false);
  const go = () => run(action, { success, onOk: () => setOpen(false) });
  const btn = <Button {...p} disabled={p.disabled || pending} onClick={confirm ? () => setOpen(true) : go}>{pending && <LoaderCircle className="animate-spin" />}{children}</Button>;
  if (!confirm) return btn;
  return (
    <>
      {btn}
      <Dialog open={open} onOpenChange={setOpen} title={confirm.title} description={confirm.text}>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
          <Button variant={p.variant === "danger" ? "danger" : "default"} onClick={go} disabled={pending}>{pending && <LoaderCircle className="animate-spin" />}{confirm.label}</Button>
        </div>
      </Dialog>
    </>
  );
}
