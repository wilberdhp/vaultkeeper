// Derivación de claves con Argon2id (hash-wasm) — CRYPTOGRAPHY.md §3/§10.
// Parámetros baseline v1: m=47104 KiB (46 MiB), t=1, p=1 (referencia OWASP
// Password Storage Cheat Sheet). Los parámetros viajan con cada clave envuelta
// para permitir migraciones futuras sin re-crear la bóveda (§13).
import { argon2id, argon2Verify } from "hash-wasm";
import { base64Decode, base64Encode } from "./base64";
import { randomBytes } from "./random";

export interface KdfParams {
  alg: "argon2id";
  /** Memoria en KiB (47104 KiB = 46 MiB). */
  m: number;
  /** Iteraciones (pasadas). */
  t: number;
  /** Paralelismo. */
  p: number;
  /** Salt en base64 (16 bytes = 128 bits). */
  salt: string;
}

export const DEFAULT_KDF_PARAMS: Omit<KdfParams, "salt"> = {
  alg: "argon2id",
  m: 47104,
  t: 1,
  p: 1,
};

/** Genera un conjunto de parámetros KDF con salt aleatorio nuevo. */
export function newKdfParams(): KdfParams {
  return { ...DEFAULT_KDF_PARAMS, salt: base64Encode(randomBytes(16)) };
}

/** Convierte a objeto plano para columnas JSON de Prisma (InputJsonObject). */
export function kdfParamsToJson(kdf: KdfParams): Record<string, string | number> {
  return { alg: kdf.alg, m: kdf.m, t: kdf.t, p: kdf.p, salt: kdf.salt };
}

/**
 * Deriva una KEK de 256 bits desde una contraseña (maestra o de recuperación).
 * Función pura: funciona en Node (tests) y en el navegador (Web Worker).
 */
export async function deriveKek(password: string, params: KdfParams): Promise<Uint8Array> {
  if (params.alg !== "argon2id") {
    throw new Error(`algoritmo KDF no soportado: ${String(params.alg)}`);
  }
  const salt = base64Decode(params.salt);
  if (salt.length < 16) {
    throw new Error("salt Argon2id demasiado corto (mínimo 128 bits)");
  }
  return argon2id({
    password,
    salt,
    iterations: params.t,
    parallelism: params.p,
    memorySize: params.m,
    hashLength: 32,
    outputType: "binary",
  });
}

// ─── Hash de contraseña de cuenta (servidor, F1-04) ──────────────────────────
// Se usa la misma configuración Argon2id para el hash de la contraseña de
// cuenta que better-auth almacenará en account.password.

/** Hash PHC de una contraseña de cuenta (formato codificado verificable). */
export async function hashAccountPassword(password: string): Promise<string> {
  return argon2id({
    password,
    salt: randomBytes(16),
    iterations: DEFAULT_KDF_PARAMS.t,
    parallelism: DEFAULT_KDF_PARAMS.p,
    memorySize: DEFAULT_KDF_PARAMS.m,
    hashLength: 32,
    outputType: "encoded",
  });
}

/** Verificación en tiempo constante contra un hash PHC. */
export async function verifyAccountPassword(password: string, hash: string): Promise<boolean> {
  return argon2Verify({ password, hash });
}
