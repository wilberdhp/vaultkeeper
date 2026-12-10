// Utilidades base64 compatibles con navegador y Node (sin Buffer).
// Se usan solo para transporte dentro de los sobres v1 (CRYPTOGRAPHY.md §4).

export function base64Encode(bytes: Uint8Array): string {
  let binary = "";
  const CHUNK = 0x8000; // evitar límites de spread con ciphertexts grandes
  for (let i = 0; i < bytes.length; i += CHUNK) {
    const chunk = bytes.subarray(i, i + CHUNK);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

export function base64Decode(encoded: string): Uint8Array {
  const binary = atob(encoded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}
