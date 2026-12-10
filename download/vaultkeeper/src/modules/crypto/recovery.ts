// Clave de recuperación — CRYPTOGRAPHY.md §6/§9.
// 256 bits aleatorios → Base32 (RFC 4648, alfabeto A–Z 2–7) → 52 caracteres
// mostrados en 13 grupos de 4 separados por guiones.
// La clave en claro se muestra UNA vez y no se almacena nunca; solo se
// persiste la VDK envuelta por ella (VaultKey keyType=RECOVERY).
import { randomBytes } from "./random";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567" as const;

export function generateRecoveryKeyBytes(): Uint8Array {
  return randomBytes(32);
}

export function formatRecoveryKey(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let output = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  // 32 bytes → 51.2 → 52 caracteres; agrupar en bloques de 4.
  const groups: string[] = [];
  for (let i = 0; i < output.length; i += 4) {
    groups.push(output.slice(i, i + 4));
  }
  return groups.join("-");
}

export function parseRecoveryKey(formatted: string): Uint8Array {
  const normalized = formatted
    .trim()
    .toUpperCase()
    .replace(/[\s-]/g, "");
  if (!/^[A-Z2-7]+$/.test(normalized)) {
    throw new Error("clave de recuperación con caracteres no válidos (Base32 esperado)");
  }
  const bytes: number[] = [];
  let bits = 0;
  let value = 0;
  for (const char of normalized) {
    value = (value << 5) | BASE32_ALPHABET.indexOf(char);
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  const result = new Uint8Array(bytes);
  if (result.length !== 32) {
    throw new Error("clave de recuperación de longitud incorrecta (se esperaban 256 bits)");
  }
  return result;
}

/** Texto del archivo offline sugerido para guardar la clave. */
export function recoveryKeyDownloadText(formatted: string, createdAtIso: string): string {
  return [
    "VAULTKEEPER — CLAVE DE RECUPERACIÓN",
    "===================================",
    "",
    `Generada: ${createdAtIso}`,
    "",
    formatted,
    "",
    "GUARDA ESTA CLAVE EN UN LUGAR SEGURO Y OFFLINE.",
    "Si pierdes la contraseña maestra y esta clave, los datos cifrados",
    "no podrán recuperarse (no existe puerta trasera).",
    "",
  ].join("\n");
}
