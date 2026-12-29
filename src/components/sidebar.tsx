"use client";
import { Blocks, Globe, LayoutDashboard, ListChecks, LogOut, Menu, Moon, Plus, Search, Settings, Sun, X } from "lucide-react";
import { useTheme } from "next-themes";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { logout } from "@/actions/auth";
import { cn } from "@/lib/utils";
import { Button } from "./ui/button";

const NAV = [
  { href: "/", label: "Panel", icon: LayoutDashboard },
  { href: "/sites", label: "Webs", icon: Globe },
  { href: "/research", label: "Investigación", icon: Search },
  { href: "/tasks", label: "Tareas", icon: ListChecks },
  { href: "/integrations", label: "Integraciones", icon: Blocks },
  { href: "/settings", label: "Ajustes", icon: Settings },
];

export function Sidebar({ workspace, user, sites, attention }: { workspace: string; user: string; sites: { id: string; name: string }[]; attention: number }) {
  const path = usePathname();
  const [open, setOpen] = useState(false);
  const { resolvedTheme, setTheme } = useTheme();
  useEffect(() => setOpen(false), [path]);
  const item = "flex items-center gap-2.5 rounded-md px-2.5 py-1.5 transition-colors hover:bg-accent";
  return (
    <>
      <div className="sticky top-0 z-30 flex h-14 items-center justify-between border-b bg-sidebar px-4 lg:hidden">
        <Link href="/" className="font-semibold">AI Website Factory</Link>
        <Button variant="ghost" size="icon" aria-label={open ? "Cerrar menú" : "Abrir menú"} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</Button>
      </div>
      <aside className={cn("fixed inset-x-0 bottom-0 top-14 z-20 flex-col overflow-y-auto border-r bg-sidebar p-3 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:w-60 lg:shrink-0", open ? "flex" : "hidden")}>
        <div className="mb-4 hidden items-center gap-2.5 px-2 pt-2 lg:flex">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon.svg" alt="" width={24} height={24} />
          <div className="min-w-0 leading-tight"><p className="font-semibold">AI Website Factory</p><p className="truncate text-xs text-muted-foreground">{workspace}</p></div>
        </div>
        <Button asChild className="mb-4 w-full"><Link href="/sites/new"><Plus />Crear web</Link></Button>
        <nav aria-label="Principal" className="grid gap-0.5">
          {NAV.map(({ href, label, icon: Icon }) => {
            const on = href === "/" ? path === "/" : path === href || (path.startsWith(`${href}/`) && href !== "/sites");
            return (
              <Link key={href} href={href} aria-current={on ? "page" : undefined} className={cn(item, on ? "bg-accent font-medium" : "text-muted-foreground")}>
                <Icon className="size-4" />{label}
                {href === "/tasks" && attention > 0 && <span className="ml-auto rounded-full bg-warn-soft px-1.5 text-xs font-medium text-warn" aria-label={`${attention} necesitan atención`}>{attention}</span>}
              </Link>
            );
          })}
        </nav>
        {sites.length > 0 && (
          <nav aria-label="Webs recientes" className="mt-6 grid gap-0.5">
            <p className="px-2.5 pb-1 text-xs font-medium text-muted-foreground">Recientes</p>
            {sites.map((s) => <Link key={s.id} href={`/sites/${s.id}`} className={cn(item, "block truncate", path.startsWith(`/sites/${s.id}`) ? "bg-accent font-medium" : "text-muted-foreground")}>{s.name}</Link>)}
          </nav>
        )}
        <div className="mt-auto flex items-center gap-1 border-t pt-3">
          <span className="min-w-0 flex-1 truncate px-2 text-[13px]">{user}</span>
          <Button variant="ghost" size="icon" aria-label="Cambiar entre modo claro y oscuro" onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}><Sun className="dark:hidden" /><Moon className="hidden dark:block" /></Button>
          <Button variant="ghost" size="icon" aria-label="Cerrar sesión" onClick={() => logout()}><LogOut /></Button>
        </div>
      </aside>
    </>
  );
}
