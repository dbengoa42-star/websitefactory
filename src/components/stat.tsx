import Link from "next/link";
import type { ReactNode } from "react";

/** `value` nulo significa «sin datos»: se explica por qué en lugar de mostrar un cero. */
export function Stat({ label, value, note, href }: { label: string; value: ReactNode | null; note?: string; href?: string }) {
  return (
    <div className="grid content-start gap-1 bg-card p-4 sm:p-5">
      <dt className="text-[13px] text-muted-foreground">{label}</dt>
      <dd className={value === null ? "text-lg text-muted-foreground" : "text-2xl font-semibold"}>{value ?? "Sin datos"}</dd>
      {note && <dd className="text-[13px] text-muted-foreground">{href ? <Link href={href} className="text-info hover:underline">{note}</Link> : note}</dd>}
    </div>
  );
}
export const StatGrid = ({ children }: { children: ReactNode }) => <dl className="grid gap-px overflow-hidden rounded-lg border bg-border grid-cols-2 lg:grid-cols-4">{children}</dl>;
