// F6-01 — TOTP RFC 6238 (HMAC-SHA-1, 6 dígitos, paso 30 s, ventana ±1) +
// Base32 RFC 4648 + URI otpauth. Función pura sobre WebCrypto (misma
// implementación válida en navegador y Node ≥ 18). El secreto nunca se
// loguea; la verificación compara en tiempo constante vía XOR acumulado.
const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const STEP_SECONDS = 30;
const DIGITS = 6;
const LOOKAHEAD = 1;

export function base32Encode(bytes: Uint8Array): string {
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
  if (bits > 0) output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  return output;
}

export function base32Decode(input: string): Uint8Array {
  const clean = input.toUpperCase().replace(/[\s=-]/g, "");
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const char of clean) {
    const index = BASE32_ALPHABET.indexOf(char);
    if (index === -1) throw new Error("invalid-base32");
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return new Uint8Array(out);
}

/** HOTP RFC 4226 con HMAC-SHA-1. */
export async function hotp(secretBytes: Uint8Array, counter: number): Promise<string> {
  const counterBytes = new Uint8Array(8);
  let remaining = counter;
  for (let i = 7; i >= 0; i -= 1) {
    counterBytes[i] = remaining & 0xff;
    remaining = Math.floor(remaining / 256);
  }
  const key = await crypto.subtle.importKey("raw", secretBytes.slice().buffer as ArrayBuffer, { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, counterBytes.buffer as ArrayBuffer));
  const offset = mac[mac.length - 1]! & 0x0f;
  const code =
    ((mac[offset]! & 0x7f) << 24) | ((mac[offset + 1]! & 0xff) << 16) | ((mac[offset + 2]! & 0xff) << 8) | (mac[offset + 3]! & 0xff);
  return String(code % 10 ** DIGITS).padStart(DIGITS, "0");
}

export async function totpAt(secretBase32: string, timeMs: number): Promise<string> {
  const counter = Math.floor(timeMs / 1000 / STEP_SECONDS);
  return hotp(base32Decode(secretBase32), counter);
}

/** Verificación con ventana ±LOOKAHEAD pasos; comparación en tiempo constante. */
export async function verifyTotp(secretBase32: string, code: string, timeMs: number): Promise<boolean> {
  const normalized = code.replace(/\s/g, "");
  if (!/^\d{6}$/.test(normalized)) return false;
  const secretBytes = base32Decode(secretBase32);
  const counter = Math.floor(timeMs / 1000 / STEP_SECONDS);
  for (let drift = -LOOKAHEAD; drift <= LOOKAHEAD; drift += 1) {
    const candidate = await hotp(secretBytes, counter + drift);
    if (constantTimeEquals(candidate, normalized)) return true;
  }
  return false;
}

function constantTimeEquals(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function generateTotpSecret(): string {
  return base32Encode(crypto.getRandomValues(new Uint8Array(20)));
}

/** URI otpauth:// para QR (issuer y account escapados). */
export function buildOtpauthUri(secretBase32: string, account: string, issuer: string): string {
  const label = encodeURIComponent(`${issuer}:${account}`);
  const params = new URLSearchParams({ secret: secretBase32, issuer, algorithm: "SHA1", digits: String(DIGITS), period: String(STEP_SECONDS) });
  return `otpauth://totp/${label}?${params.toString()}`;
}

/** Parseo mínimo para validar URIs pegadas (usado en pruebas e import). */
export function parseOtpauthUri(uri: string): { secret: string; issuer: string | null } | null {
  try {
    const url = new URL(uri);
    if (url.protocol !== "otpauth:" || url.host !== "totp") return null;
    const secret = url.searchParams.get("secret");
    if (secret === null) return null;
    base32Decode(secret); // valida alfabeto
    return { secret, issuer: url.searchParams.get("issuer") };
  } catch {
    return null;
  }
}
