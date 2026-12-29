import "server-only";
import { resolve4 } from "node:dns/promises";
import type { Domain, Site } from "@/generated/prisma/client";
import { db } from "../db";
import { env } from "../env";
import { UserError } from "../errors";
import { Vercel, vercelProject, type DnsRecord } from "../integrations/vercel";
import { requestPublish, vercelName } from "./publish";

/** Proyecto de Vercel que debe recibir el dominio, si lo hay. */
async function target(site: Site, create: boolean) {
  if (site.target === "VERCEL") {
    const v = await Vercel.for(site.workspaceId);
    let id = site.vercelProjectId;
    if (!id && create) {
      id = await v.ensureProject(vercelName(site));
      await db.site.update({ where: { id: site.id }, data: { vercelProjectId: id } });
    }
    return id ? { v, id } : null;
  }
  return vercelProject() ? { v: await Vercel.for(site.workspaceId), id: vercelProject()! } : null;
}

export async function addDomain(site: Site, host: string) {
  if (await db.domain.findUnique({ where: { host } })) throw new UserError("Ese dominio ya está en uso en una web.");
  const reserved = [env.sitesBaseDomain, new URL(env.appUrl).host].map((h) => h.replace(/:\d+$/, ""));
  if (reserved.some((r) => host === r || host.endsWith(`.${r}`))) throw new UserError("Ese dominio pertenece a la plataforma.");
  const t = await target(site, true);
  if (t) await t.v.addDomain(t.id, host);
  else if (!env.platformIp) throw new UserError("Falta configurar PLATFORM_VERCEL_PROJECT_ID o PLATFORM_IP en el servidor, o elige Vercel como destino.");
  return checkDomain(site, await db.domain.create({ data: { siteId: site.id, host } }));
}

export async function checkDomain(site: Site, d: Domain) {
  let ok = false, records: DnsRecord[] = [], lastError: string | null = null;
  try {
    const t = await target(site, false);
    if (t) ({ ok, records } = await t.v.domainStatus(t.id, d.host));
    else if (env.platformIp) {
      records = [{ type: "A", name: d.host, value: env.platformIp }];
      ok = (await resolve4(d.host).catch(() => [] as string[])).includes(env.platformIp);
    }
  } catch (e) {
    if (!(e instanceof UserError)) throw e;
    lastError = e.message;
  }
  const hasPrimary = await db.domain.findFirst({ where: { siteId: site.id, isPrimary: true, id: { not: d.id } } });
  const becomesPrimary = ok && !hasPrimary;
  const updated = await db.domain.update({ where: { id: d.id }, data: { status: lastError ? "ERROR" : ok ? "VERIFIED" : "PENDING_DNS", ...(records.length ? { dnsRecords: records } : {}), lastError, checkedAt: new Date(), ...(becomesPrimary ? { isPrimary: true } : {}) } });
  // El dominio principal cambia canonical, sitemap y Open Graph: hay que regenerar.
  if (becomesPrimary && !d.isPrimary && site.status === "PUBLISHED") await requestPublish(site, `Dominio ${d.host}`);
  return updated;
}

export async function removeDomain(site: Site, d: Domain) {
  const t = await target(site, false).catch(() => null);
  if (t) await t.v.removeDomain(t.id, d.host);
  await db.domain.delete({ where: { id: d.id } });
  if (d.isPrimary && site.status === "PUBLISHED") await requestPublish(site, "Dominio retirado");
}
