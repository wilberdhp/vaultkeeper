// F3-03 — Detección de filtraciones con HIBP Pwned Passwords (k-anonymity):
// el cliente calcula el SHA-1 LOCALMENTE, envía solo los 5 primeros caracteres
// del hex y compara el sufijo (35 restantes) contra la respuesta. La contraseña
// jamás viaja, ni siquiera su hash completo.

/** SHA-1 en hex MAYÚSCULAS vía WebCrypto (disponible en cliente y Node 24). */
export async function sha1Hex(text: string): Promise<string> {
  const data = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest("SHA-1", data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("").toUpperCase();
}

/** k-anonymity: prefijo de 5 caracteres que viaja al servidor/proxy. */
export function prefixOf(sha1: string): string {
  return sha1.slice(0, 5);
}

/** Sufijo de 35 caracteres que NUNCA viaja (se compara localmente). */
export function suffixOf(sha1: string): string {
  return sha1.slice(5);
}

/** Valida el formato de un prefijo antes de aceptarlo en el proxy. */
export function validatePrefix(prefix: string): boolean {
  return /^[0-9A-Fa-f]{5}$/.test(prefix);
}

/** Convierte la respuesta del rango HIBP ("SUFIX:COUNT\n…") en un mapa.
 * Solo acepta sufijos hex de 35 caracteres (spec de HIBP): líneas malformadas
 * o con otro contenido se descartan. */
export function parseRangeResponse(text: string): Map<string, number> {
  const map = new Map<string, number>();
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (trimmed === "") continue;
    const separator = trimmed.indexOf(":");
    if (separator !== 35) continue;
    const suffix = trimmed.slice(0, 35).trim().toUpperCase();
    if (!/^[0-9A-F]{35}$/.test(suffix)) continue;
    const count = Number.parseInt(trimmed.slice(separator + 1).trim(), 10);
    if (!Number.isNaN(count)) map.set(suffix, count);
  }
  return map;
}

/** Número de apariciones del hash completo en la respuesta (0 si ninguna). */
export function lookupCount(sha1: string, responseText: string): number {
  const map = parseRangeResponse(responseText);
  return map.get(suffixOf(sha1)) ?? 0;
}
