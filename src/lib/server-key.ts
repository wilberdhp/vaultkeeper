// F6 — Clave de SERVIDOR para secretos que deben verificarse antes del
// desbloqueo (secret TOTP, nombres de dispositivo). Derivada de
// BETTER_AUTH_SECRET con HKDF-SHA-256; nunca sale del proceso servidor y
// jamás se aplica a datos de la bóveda (esos usan la VDK del cliente).
// Módulo exclusivo de servidor: nunca importar desde el cliente.
import { createHmac, createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

let cachedKey: Buffer | null = null;

function getAppSecret(): string {
  const secret = process.env.BETTER_AUTH_SECRET;
  if (secret === undefined || secret.length < 16) {
    // better-auth ya exige el secret en producción; aquí solo blindamos dev.
    throw new Error("BETTER_AUTH_SECRET missing or too short");
  }
  return secret;
}

/** HKDF-SHA-256 (extract→expand) sobre el secret de la app. */
export function getServerAesKey(): Buffer {
  if (cachedKey !== null) return cachedKey;
  const ikm = Buffer.from(getAppSecret(), "utf8");
  const salt = Buffer.from("vaultkeeper/server-key/v1", "utf8");
  const prk = createHmac("sha256", salt).update(ikm).digest();
  const okm = createHmac("sha256", prk).update(Buffer.from("aes-256-gcm", "utf8")).digest().subarray(0, 32);
  cachedKey = okm;
  return cachedKey;
}

/** Sobre cifrado AES-256-GCM del servidor: base64(nonce ‖ ciphertext ‖ tag). */
export function serverEncrypt(plaintext: string): string {
  const nonce = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", getServerAesKey(), nonce);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  return Buffer.concat([nonce, ciphertext, cipher.getAuthTag()]).toString("base64");
}

export function serverDecrypt(token: string): string {
  const raw = Buffer.from(token, "base64");
  const nonce = raw.subarray(0, 12);
  const tag = raw.subarray(raw.length - 16);
  const ciphertext = raw.subarray(12, raw.length - 16);
  const decipher = createDecipheriv("aes-256-gcm", getServerAesKey(), nonce);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}
