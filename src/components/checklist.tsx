import { Check, CircleAlert, X } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";

type Item = { id: string; label: string; ok: boolean; hint: string; blocking?: boolean; tab?: string };
export function Checklist({ items, siteId }: { items: Item[]; siteId?: string }) {
  return (
    <ul className="grid gap-3">
      {items.map((c) => {
        const Icon = c.ok ? Check : c.blocking ? CircleAlert : X;
        return (
          <li key={c.id} className="flex gap-2.5">
            <Icon aria-hidden className={cn("mt-0.5 size-4 shrink-0", c.ok ? "text-good" : c.blocking ? "text-bad" : "text-warn")} />
            <div className="min-w-0"><p><span className="sr-only">{c.ok ? "Correcto: " : "Pendiente: "}</span>{c.label}{c.blocking && !c.ok && <span className="ml-2 text-[13px] text-bad">Necesario para publicar</span>}</p>
              {!c.ok && <p className="text-[13px] text-muted-foreground">{c.hint} {siteId && c.tab && <Link href={`/sites/${siteId}/${c.tab}`} className="text-info hover:underline">Resolver</Link>}</p>}</div>
          </li>
        );
      })}
    </ul>
  );
}
