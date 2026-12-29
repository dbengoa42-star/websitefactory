import "server-only";

const opt = (k: string) => process.env[k]?.trim() || undefined;
function req(k: string) {
  const v = opt(k);
  if (!v) throw new Error(`Falta la variable de entorno ${k}. Consulta .env.example.`);
  return v;
}

export const env = {
  get databaseUrl() { return req("DATABASE_URL"); },
  get encryptionKey() { return req("ENCRYPTION_KEY"); },
  get appUrl() { return (opt("APP_URL") ?? "http://localhost:3000").replace(/\/$/, ""); },
  get sitesBaseDomain() { return opt("SITES_BASE_DOMAIN") ?? "localhost:3000"; },
  get cronSecret() { return opt("CRON_SECRET"); },
  get allowSignup() { return opt("ALLOW_SIGNUP") === "true"; },
  get anthropicKey() { return opt("ANTHROPIC_API_KEY"); },
  get googleClientId() { return opt("GOOGLE_CLIENT_ID"); },
  get googleClientSecret() { return opt("GOOGLE_CLIENT_SECRET"); },
  get blobToken() { return opt("BLOB_READ_WRITE_TOKEN"); },
  get platformVercelProjectId() { return opt("PLATFORM_VERCEL_PROJECT_ID"); },
  get platformIp() { return opt("PLATFORM_IP"); },
  get jobsInline() { return opt("JOBS_INLINE") !== "false"; },
};

/** Las webs sin dominio usan http en local y https en producción. */
export function siteOrigin(slug: string, primaryDomain?: string | null) {
  if (primaryDomain) return `https://${primaryDomain}`;
  const base = env.sitesBaseDomain;
  const proto = /^(localhost|127\.)/.test(base) ? "http" : "https";
  return `${proto}://${slug}.${base}`;
}
