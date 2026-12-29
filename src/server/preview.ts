import "server-only";
import { createHmac } from "node:crypto";
import { safeEqual } from "./crypto";
import { env } from "./env";

const sign = (v: string) => createHmac("sha256", env.encryptionKey).update(`preview:${v}`).digest("base64url").slice(0, 32);

/**
 * Enlace firmado y temporal. La vista previa se ejecuta en un origen aislado sin
 * acceso a la sesión, así que el permiso viaja en la propia dirección.
 */
export function previewBase(siteId: string, hours = 12) {
  const exp = Math.floor(Date.now() / 1000 / 3600 + hours) * 3600;
  const v = `${siteId}.${exp}`;
  return `/preview/${v}.${sign(v)}`;
}
export function readPreviewToken(token: string): string | null {
  const [siteId, exp, sig] = token.split(".");
  if (!siteId || !exp || !sig || !safeEqual(sig, sign(`${siteId}.${exp}`)) || Number(exp) * 1000 < Date.now()) return null;
  return siteId;
}
