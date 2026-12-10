// CSPRNG central (SEC-15): toda la aleatoriedad de VaultKeeper pasa por aquí.
// Prohibido Math.random() — regla de ESLint activa.

const MAX_U32 = 2 ** 32;

/** Bytes aleatorios criptográficamente seguros. */
export function randomBytes(length: number): Uint8Array {
  if (!Number.isInteger(length) || length <= 0 || length > 2 ** 21) {
    throw new RangeError("longitud de bytes aleatorios fuera de rango");
  }
  const bytes = new Uint8Array(length);
  globalThis.crypto.getRandomValues(bytes);
  return bytes;
}

/** Entero uniforme en [0, maxExclusive) mediante muestreo por rechazo.
 * Evita el sesgo de módulo (CRYPTOGRAPHY.md §11). */
export function randomInt(maxExclusive: number): number {
  if (!Number.isInteger(maxExclusive) || maxExclusive <= 0 || maxExclusive > MAX_U32) {
    throw new RangeError("límite fuera de rango para randomInt");
  }
  if (maxExclusive === 1) return 0;
  const limit = Math.floor(MAX_U32 / maxExclusive) * maxExclusive; // zona sin sesgo
  const buf = new Uint32Array(1);
  for (;;) {
    globalThis.crypto.getRandomValues(buf);
    const value = buf[0] as number;
    if (value < limit) return value % maxExclusive;
  }
}

/** Selecciona un elemento uniforme de una lista (para passphrases, Fase 2). */
export function pickUniform<T>(items: readonly T[]): T {
  if (items.length === 0) throw new RangeError("lista vacía");
  return items[randomInt(items.length)] as T;
}
