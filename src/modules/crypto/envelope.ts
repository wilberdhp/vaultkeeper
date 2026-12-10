// Formato del sobre cifrado v1 — CRYPTOGRAPHY.md §4.
// Estructura canónica con orden de claves fijo (importante para hashing y
// comparaciones). El servidor valida estructura (Zod) pero no descifra.
import { z } from "zod";
import { base64Decode, base64Encode } from "./base64";
import { randomBytes } from "./random";
import type { KdfParams } from "./kdf";
export const CRYPTO_VERSION = 1 as const;

export const kdfParamsSchema = z.object({
  alg: z.literal("argon2id"),
  m: z.number().int().min(8192).max(4 * 1024 * 1024), // 8 MiB … 4 GiB
  t: z.number().int().min(1).max(64),
  p: z.number().int().min(1).max(8),
  salt: z.string().min(16), // base64 de ≥ 12 bytes
});

export const envelopeSchema = z.object({
  v: z.literal(CRYPTO_VERSION),
  alg: z.literal("AES-256-GCM"),
  kdf: kdfParamsSchema.nullable(),
  nonce: z.string().min(16), // base64 de 12 bytes
  ct: z.string().min(1), // base64(ciphertext + tag GCM 128 bits)
  aad: z.string().min(1),
  keyId: z.string().min(1).nullable(),
});

export type Envelope = z.infer<typeof envelopeSchema>;

/** Sobres de clave envuelta: kdf no nulo, keyId nulo (la clave envuelta ES la referencia).
 * Devuelve los parámetros KDF garantizados no nulos para uso posterior. */
export function assertWrappedKeyEnvelope(envelope: Envelope): KdfParams {
  if (envelope.kdf === null) {
    throw new Error("sobre de clave envuelta debe declarar parámetros KDF");
  }
  if (envelope.keyId !== null) {
    throw new Error("sobre de clave envuelta no debe declarar keyId");
  }
  return envelope.kdf;
}

/** Sobres de datos: kdf nulo (quien descifra ya posee la VDK). */
export function assertDataEnvelope(envelope: Envelope): void {
  if (envelope.kdf !== null) {
    throw new Error("sobre de datos no debe declarar parámetros KDF");
  }
  if (envelope.keyId === null) {
    throw new Error("sobre de datos debe declarar keyId de la VDK usada");
  }
}

/** Serialización canónica: orden de claves fijo e independiente del objeto de entrada. */
export function serializeEnvelope(envelope: Envelope): string {
  const ordered = {
    v: envelope.v,
    alg: envelope.alg,
    kdf: envelope.kdf,
    nonce: envelope.nonce,
    ct: envelope.ct,
    aad: envelope.aad,
    keyId: envelope.keyId,
  };
  return JSON.stringify(ordered);
}

export function parseEnvelope(json: string): Envelope {
  const raw: unknown = JSON.parse(json);
  return envelopeSchema.parse(raw);
}

/** Construye el envelope con las partes ya cifradas (uso interno de keys.ts). */
export function buildEnvelope(input: {
  ciphertext: Uint8Array;
  nonce: Uint8Array;
  aad: string;
  kdf: KdfParams | null;
  keyId: string | null;
}): Envelope {
  return {
    v: CRYPTO_VERSION,
    alg: "AES-256-GCM",
    kdf: input.kdf,
    nonce: base64Encode(input.nonce),
    ct: base64Encode(input.ciphertext),
    aad: input.aad,
    keyId: input.keyId,
  };
}

/** Validación mínima estructural de un nonce (12 bytes = 96 bits). */
export function decodeNonce(envelope: Envelope): Uint8Array {
  const nonce = base64Decode(envelope.nonce);
  if (nonce.length !== 12) {
    throw new Error("nonce debe ser de 12 bytes (96 bits)");
  }
  return nonce;
}

export function newNonce(): Uint8Array {
  return randomBytes(12);
}
