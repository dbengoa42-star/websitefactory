import "server-only";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@/generated/prisma/client";
import { env } from "./env";

const g = globalThis as unknown as { prisma?: PrismaClient };

function create() {
  return new PrismaClient({ adapter: new PrismaPg({ connectionString: env.databaseUrl, max: 10 }) });
}

/** Perezoso: `next build` importa los módulos sin necesitar la base de datos. */
export const db = new Proxy({} as PrismaClient, {
  get(_t, prop) {
    g.prisma ??= create();
    const v = Reflect.get(g.prisma, prop);
    return typeof v === "function" ? v.bind(g.prisma) : v;
  },
});
