import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

export const Table = ({ className, ...p }: ComponentProps<"table">) => <div className="relative overflow-x-auto"><table className={cn("w-full text-sm", className)} {...p} /></div>;
export const Th = ({ className, ...p }: ComponentProps<"th">) => <th scope="col" className={cn("whitespace-nowrap border-b px-5 py-2.5 text-left text-[13px] font-medium text-muted-foreground", className)} {...p} />;
export const Td = ({ className, ...p }: ComponentProps<"td">) => <td className={cn("border-b px-5 py-3 align-middle", className)} {...p} />;
export const Tr = ({ className, ...p }: ComponentProps<"tr">) => <tr className={cn("transition-colors last:[&>td]:border-0 hover:bg-muted/50", className)} {...p} />;
