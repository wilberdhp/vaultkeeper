// Operaciones AES-256-GCM con la clave de datos (VDK) y claves envueltas —
// CRYPTOGRAPHY.md §3/§4. Cifrado autenticado SIEMPRE, con AAD por registro.
import { base64Decode } from "./base64";
import { buildEnvelope, decodeNonce, newNonce, parseEnvelope, serializeEnvelope, type Envelope } from "./envelope";
import { deriveKek, newKdfParams, type KdfParams } from "./kdf";
import type { AadContext } from "./aad";
import { aadForWrappedKey } from "./aad";
import { randomBytes } from "./random";

export const VDK_LENGTH_BYTES = 32; // 256 bits

export interface WrappedKey {
  /** Identificador público de la VDK que esta envoltura protege. */
  keyId: string;
  keyType: "PASSWORD" | "RECOVERY";
  envelope: Envelope;
}

export class WrongKeyError extends Error {
  constructor() {
    super("clave incorrecta o sobre no válido (etiqueta GCM no coincide)");
    this.name = "WrongKeyError";
  }
}

/** Importa bytes como clave AES-GCM NO extraíble (CRYPTOGRAPHY.md §7). */
export async function importDataKey(rawBits: Uint8Array): Promise<CryptoKey> {
  if (rawBits.length !== VDK_LENGTH_BYTES) {
    throw new Error(`la clave de datos debe ser de ${VDK_LENGTH_BYTES} bytes`);
  }
  return crypto.subtle.importKey("raw", rawBits as BufferSource, "AES-GCM", false, [
    "encrypt",
    "decrypt",
  ]);
}

/** Genera una nueva clave de datos (VDK) de 256 bits. */
export function generateDataKey(): Uint8Array {
  return randomBytes(VDK_LENGTH_BYTES);
}

interface EncryptParts {
  plaintext: string;
  nonce: Uint8Array;
  ciphertext: Uint8Array;
}

async function encryptRaw(key: CryptoKey, plaintext: string, aad: string): Promise<EncryptParts> {
  const nonce = newNonce();
  const iv = nonce as BufferSource;
  const data = new TextEncoder().encode(plaintext) as BufferSource;
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: new TextEncoder().encode(aad) as BufferSource }, key, data),
  );
  return { plaintext, nonce, ciphertext };
}

/** Cifra un texto con la VDK y devuelve el sobre v1 listo para persistir. */
export async function encryptToEnvelope(
  key: CryptoKey,
  plaintext: string,
  aad: string,
  keyId: string,
): Promise<Envelope> {
  const { nonce, ciphertext } = await encryptRaw(key, plaintext, aad);
  return buildEnvelope({ ciphertext, nonce, aad, kdf: null, keyId });
}

/** Descifra un sobre v1 con la VDK. Lanza WrongKeyError si la etiqueta GCM falla. */
export async function decryptFromEnvelope(key: CryptoKey, envelope: Envelope, aad: string): Promise<string> {
  const nonce = decodeNonce(envelope);
  try {
    const plaintext = await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: nonce as BufferSource,
        additionalData: new TextEncoder().encode(aad) as BufferSource,
      },
      key,
      base64Decode(envelope.ct) as BufferSource,
    );
    return new TextDecoder().decode(plaintext);
  } catch {
    throw new WrongKeyError();
  }
}

/** Envuelve la VDK con una KEK derivada de Argon2id (contraseña maestra o
 * clave de recuperación). Devuelve el sobre completo con kdf incluido. */
export async function wrapDataKey(
  vdkRaw: Uint8Array,
  keyId: string,
  keyType: "PASSWORD" | "RECOVERY",
  wrappingPassword: string,
  vaultId: string,
  kdfParams?: KdfParams,
): Promise<WrappedKey> {
  const params = kdfParams ?? newKdfParams();
  const kek = await deriveKek(wrappingPassword, params);
  const aad = aadForWrappedKey({ vaultId, recordId: keyId }, keyType);
  const nonce = newNonce();
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt(
      { name: "AES-GCM", iv: nonce as BufferSource, additionalData: new TextEncoder().encode(aad) as BufferSource },
      await importTempAesKey(kek),
      vdkRaw as BufferSource,
    ),
  );
  const envelope = buildEnvelope({ ciphertext, nonce, aad, kdf: params, keyId: null });
  return { keyId, keyType, envelope };
}

/** Desenvuelve la VDK desde una envoltura usando la contraseña correspondiente. */
export async function unwrapDataKey(
  wrapped: WrappedKey,
  wrappingPassword: string,
  vaultId: string,
): Promise<Uint8Array> {
  const { envelope } = wrapped;
  if (envelope.kdf === null) throw new WrongKeyError();
  const aad = aadForWrappedKey({ vaultId, recordId: wrapped.keyId }, wrapped.keyType);
  if (envelope.aad !== aad) throw new WrongKeyError();
  const kek = await deriveKek(wrappingPassword, envelope.kdf);
  const nonce = decodeNonce(envelope);
  try {
    const vdk = await crypto.subtle.decrypt(
      {
        name: "AES-GCM",
        iv: nonce as BufferSource,
        additionalData: new TextEncoder().encode(aad) as BufferSource,
      },
      await importTempAesKey(kek),
      base64Decode(envelope.ct) as BufferSource,
    );
    const raw = new Uint8Array(vdk);
    if (raw.length !== VDK_LENGTH_BYTES) throw new WrongKeyError();
    return raw;
  } catch (error) {
    if (error instanceof WrongKeyError) throw error;
    throw new WrongKeyError();
  }
}

/** Clave AES-GCM temporal para envolver/desenvolver la VDK (solo dentro de
 * la función: nunca se retiene ni se exporta). */
async function importTempAesKey(rawBits: Uint8Array): Promise<CryptoKey> {
  return crypto.subtle.importKey("raw", rawBits as BufferSource, "AES-GCM", false, [
    "encrypt",
    "decrypt",
  ]);
}

/** Serializa una envoltura para enviarla al servidor. */
export function serializeWrappedKey(wrapped: WrappedKey): string {
  return serializeEnvelope(wrapped.envelope);
}

export function parseWrappedKey(json: string, keyId: string, keyType: "PASSWORD" | "RECOVERY"): WrappedKey {
  return { keyId, keyType, envelope: parseEnvelope(json) };
}

/** Contexto AAD reexportado por conveniencia para el resto de módulos. */
export type { AadContext };
