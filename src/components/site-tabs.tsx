"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { cn } from "@/lib/utils";

const TABS = [["", "Resumen"], ["articles", "Artículos"], ["calendar", "Calendario"], ["keywords", "Palabras clave"], ["design", "Diseño"], ["pages", "Páginas"], ["seo", "SEO"], ["adsense", "AdSense"], ["compliance", "Legal y calidad"], ["publish", "Publicación"], ["messages", "Mensajes"], ["settings", "Ajustes"]] as const;
export function SiteTabs({ siteId, unread, review }: { siteId: string; unread: number; review: number }) {
  const path = usePathname();
  const cur = useRef<HTMLAnchorElement>(null);
  useEffect(() => { const a = cur.current; a?.parentElement?.scrollTo({ left: a.offsetLeft - 80 }); }, [path]);
  return (
    <nav aria-label="Apartados de la web" className="relative mb-8 flex gap-0.5 overflow-x-auto border-b">
      {TABS.map(([k, label]) => {
        const href = `/sites/${siteId}${k && `/${k}`}`;
        const on = k ? path.startsWith(href) : path === href;
        const n = k === "messages" ? unread : k === "articles" ? review : 0;
        return <Link key={k} ref={on ? cur : undefined} href={href} aria-current={on ? "page" : undefined} className={cn("-mb-px whitespace-nowrap border-b-2 px-2 py-2.5 text-[13px] transition-colors", on ? "border-foreground font-medium" : "border-transparent text-muted-foreground hover:text-foreground")}>{label}{n > 0 && <span className="ml-1.5 rounded-full bg-warn-soft px-1.5 text-xs font-medium text-warn">{n}</span>}</Link>;
      })}
    </nav>
  );
}
