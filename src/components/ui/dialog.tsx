"use client";
import { X } from "lucide-react";
import { Dialog as D } from "radix-ui";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

export function Dialog({ trigger, title, description, children, open, onOpenChange, wide }: { trigger?: ReactNode; title: string; description?: string; children: ReactNode; open?: boolean; onOpenChange?: (o: boolean) => void; wide?: boolean }) {
  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      {trigger && <D.Trigger asChild>{trigger}</D.Trigger>}
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-black/45 data-[state=open]:animate-in data-[state=open]:fade-in" />
        <D.Content {...(description ? {} : { "aria-describedby": undefined })} className={cn("fixed left-1/2 top-1/2 z-50 grid max-h-[90dvh] w-[calc(100%-2rem)] -translate-x-1/2 -translate-y-1/2 gap-4 overflow-y-auto rounded-lg border bg-popover p-6 shadow-xl data-[state=open]:animate-in data-[state=open]:fade-in data-[state=open]:zoom-in-95", wide ? "max-w-3xl" : "max-w-lg")}>
          <div className="pr-8">
            <D.Title className="text-base font-semibold">{title}</D.Title>
            {description && <D.Description className="mt-1 text-[13px] text-muted-foreground">{description}</D.Description>}
          </div>
          {children}
          <D.Close className="absolute right-4 top-4 rounded-md p-1 text-muted-foreground hover:bg-accent" aria-label="Cerrar"><X className="size-4" /></D.Close>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
