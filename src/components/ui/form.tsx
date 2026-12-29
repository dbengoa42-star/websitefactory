"use client";
import { Checkbox as C, Label as L, Switch as S } from "radix-ui";
import { Check } from "lucide-react";
import { useId, type ComponentProps, type ReactNode } from "react";
import { cn } from "@/lib/utils";

const field = "w-full rounded-md border border-input bg-card px-3 text-sm transition-colors placeholder:text-muted-foreground/70 focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-ring/30 focus-visible:outline-offset-0 disabled:opacity-60 aria-invalid:border-bad";
export const Input = ({ className, ...p }: ComponentProps<"input">) => <input className={cn(field, "h-9", p.type === "color" && "w-14 p-1", p.type === "file" && "py-1.5", className)} {...p} />;
export const Textarea = ({ className, ...p }: ComponentProps<"textarea">) => <textarea className={cn(field, "min-h-20 py-2", className)} {...p} />;
export const Select = ({ className, ...p }: ComponentProps<"select">) => <select className={cn(field, "h-9 pr-8", className)} {...p} />;
export const Label = ({ className, ...p }: ComponentProps<typeof L.Root>) => <L.Root className={cn("text-[13px] font-medium", className)} {...p} />;

/** Etiqueta, control y ayuda enlazados para lectores de pantalla. */
export function Field({ label, hint, children, className }: { label: string; hint?: ReactNode; className?: string; children: (p: { id: string; "aria-describedby"?: string }) => ReactNode }) {
  const id = useId();
  return (
    <div className={cn("grid content-start gap-1.5", className)}>
      <Label htmlFor={id}>{label}</Label>
      {children({ id, ...(hint ? { "aria-describedby": `${id}-h` } : {}) })}
      {hint && <p id={`${id}-h`} className="text-[13px] text-muted-foreground">{hint}</p>}
    </div>
  );
}
export function Switch({ label, hint, className, ...p }: ComponentProps<typeof S.Root> & { label: string; hint?: ReactNode }) {
  const id = useId();
  return (
    <div className={cn("flex items-start justify-between gap-4", className)}>
      <div>
        <Label htmlFor={id}>{label}</Label>
        {hint && <p id={`${id}-h`} className="mt-0.5 text-[13px] text-muted-foreground">{hint}</p>}
      </div>
      <S.Root id={id} aria-describedby={hint ? `${id}-h` : undefined} className="mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full border border-transparent bg-input p-0.5 transition-colors disabled:opacity-50 data-[state=checked]:bg-ring" {...p}>
        <S.Thumb className="block size-4 rounded-full bg-white shadow-sm transition-transform data-[state=checked]:translate-x-3.5" />
      </S.Root>
    </div>
  );
}
export const Checkbox = ({ className, ...p }: ComponentProps<typeof C.Root>) => (
  <C.Root className={cn("size-4 shrink-0 rounded-[4px] border border-input bg-card data-[state=checked]:border-ring data-[state=checked]:bg-ring data-[state=checked]:text-white", className)} {...p}>
    <C.Indicator className="grid place-items-center"><Check className="size-3" strokeWidth={3} /></C.Indicator>
  </C.Root>
);
