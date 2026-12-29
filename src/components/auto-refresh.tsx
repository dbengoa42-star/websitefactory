"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Refresca la pantalla mientras hay trabajo en curso y la pestaña está visible. */
export function AutoRefresh({ active, seconds = 4 }: { active: boolean; seconds?: number }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const t = setInterval(() => { if (!document.hidden) router.refresh(); }, seconds * 1000);
    return () => clearInterval(t);
  }, [active, seconds, router]);
  return null;
}
