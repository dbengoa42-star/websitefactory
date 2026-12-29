import "server-only";
import { createHash } from "node:crypto";
import { PermanentError, UserError } from "../errors";
import { getCredentials } from "./credentials";

const API = "https://api.vercel.com";
export type DnsRecord = { type: string; name: string; value: string };

export class Vercel {
  constructor(private token: string, private teamId = "") {}

  static async for(workspaceId: string) {
    const c = await getCredentials(workspaceId, "VERCEL");
    if (!c) throw new PermanentError("Conecta tu cuenta de Vercel en Integraciones.");
    return new Vercel(c.token, c.teamId);
  }

  private async call<T>(method: string, path: string, opts: { body?: unknown; raw?: Uint8Array<ArrayBuffer>; headers?: Record<string, string>; allow?: number[] } = {}): Promise<{ status: number; data: T }> {
    const url = new URL(API + path);
    if (this.teamId) url.searchParams.set("teamId", this.teamId);
    let r: Response;
    try {
      r = await fetch(url, {
        method, signal: AbortSignal.timeout(60_000),
        headers: { Authorization: `Bearer ${this.token}`, ...(opts.raw ? {} : { "Content-Type": "application/json" }), ...opts.headers },
        body: opts.raw ?? (opts.body === undefined ? undefined : JSON.stringify(opts.body)),
      });
    } catch {
      throw new UserError("No se pudo conectar con Vercel.");
    }
    const data = (await r.json().catch(() => ({}))) as T & { error?: { message?: string } };
    if (r.ok || opts.allow?.includes(r.status)) return { status: r.status, data };
    const msg = `Vercel: ${data.error?.message ?? `error ${r.status}`}`;
    throw r.status === 429 || r.status >= 500 ? new UserError(msg) : new PermanentError(r.status === 401 || r.status === 403 ? `${msg}. Revisa el token en Integraciones.` : msg);
  }

  async whoami() {
    return (await this.call<{ user: { username: string } }>("GET", "/v2/user")).data.user.username;
  }

  async ensureProject(name: string): Promise<string> {
    const found = await this.call<{ id?: string }>("GET", `/v9/projects/${encodeURIComponent(name)}`, { allow: [404] });
    if (found.status === 200 && found.data.id) return found.data.id;
    return (await this.call<{ id: string }>("POST", "/v11/projects", { body: { name, framework: null } })).data.id;
  }

  /** Sube los archivos por su huella y crea un despliegue estático de producción. */
  async deploy(projectId: string, name: string, files: { path: string; data: Uint8Array<ArrayBuffer> }[]) {
    const refs = files.map((f) => ({ file: f.path, sha: createHash("sha1").update(f.data).digest("hex"), size: f.data.length, data: f.data }));
    for (let i = 0; i < refs.length; i += 10) {
      await Promise.all(refs.slice(i, i + 10).map((f) => this.call("POST", "/v2/files", { raw: f.data, headers: { "Content-Type": "application/octet-stream", "x-vercel-digest": f.sha } })));
    }
    return (await this.call<{ id: string; url: string; readyState: string }>("POST", "/v13/deployments?skipAutoDetectionConfirmation=1", {
      body: { name, project: projectId, target: "production", files: refs.map(({ file, sha, size }) => ({ file, sha, size })), projectSettings: { framework: null, buildCommand: null, installCommand: null, outputDirectory: null } },
    })).data;
  }

  async deployment(id: string) {
    return (await this.call<{ readyState: string; url: string; alias?: string[]; errorMessage?: string }>("GET", `/v13/deployments/${id}`)).data;
  }

  async addDomain(projectId: string, host: string) {
    const r = await this.call<{ error?: { code?: string; message?: string } }>("POST", `/v10/projects/${projectId}/domains`, { body: { name: host }, allow: [400, 409] });
    if (r.status >= 400) {
      // Si ya estaba en este mismo proyecto no es un error.
      const mine = await this.call("GET", `/v9/projects/${projectId}/domains/${host}`, { allow: [404] });
      if (mine.status === 404) throw new PermanentError(`Vercel: ${r.data.error?.message ?? "no se pudo añadir el dominio"}`);
    }
  }
  async removeDomain(projectId: string, host: string) {
    await this.call("DELETE", `/v9/projects/${projectId}/domains/${host}`, { allow: [404] });
  }

  async domainStatus(projectId: string, host: string): Promise<{ ok: boolean; records: DnsRecord[] }> {
    type D = { verified: boolean; apexName: string; verification?: { type: string; domain: string; value: string }[] };
    let d = (await this.call<D>("GET", `/v9/projects/${projectId}/domains/${host}`)).data;
    if (!d.verified) {
      await this.call("POST", `/v9/projects/${projectId}/domains/${host}/verify`, { allow: [400] });
      d = (await this.call<D>("GET", `/v9/projects/${projectId}/domains/${host}`)).data;
    }
    const cfg = (await this.call<{ misconfigured: boolean; recommendedIPv4?: { rank: number; value: string[] }[]; recommendedCNAME?: { rank: number; value: string }[] }>("GET", `/v6/domains/${host}/config?projectIdOrName=${projectId}`)).data;
    const best = <T extends { rank: number }>(l?: T[]) => [...(l ?? [])].sort((a, b) => a.rank - b.rank)[0];
    const records: DnsRecord[] = (d.verification ?? []).map((v) => ({ type: v.type, name: v.domain, value: v.value }));
    if (host === d.apexName) records.push({ type: "A", name: host, value: best(cfg.recommendedIPv4)?.value[0] ?? "76.76.21.21" });
    else records.push({ type: "CNAME", name: host, value: best(cfg.recommendedCNAME)?.value ?? "cname.vercel-dns.com" });
    return { ok: d.verified && !cfg.misconfigured, records };
  }
}

/** Proyecto en el que corre la propia plataforma, si está en Vercel. */
export const vercelProject = () => process.env.PLATFORM_VERCEL_PROJECT_ID?.trim() || null;
