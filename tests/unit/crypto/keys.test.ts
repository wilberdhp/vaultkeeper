// C-01…C-05, C-11 — pruebas criptográficas obligatorias (CRYPTOGRAPHY.md §14).
// La Fase 1 no almacena secretos reales hasta que estas pruebas pasan en CI.
import { describe, expect, it } from "vitest";
import { encryptToEnvelope, decryptFromEnvelope, importDataKey, generateDataKey } from "@/modules/crypto/keys";
import { parseEnvelope, serializeEnvelope, envelopeSchema } from "@/modules/crypto/envelope";
import { aadForItem, aadForEnvVar } from "@/modules/crypto/aad";
import { randomInt, randomBytes } from "@/modules/crypto/random";

const AAD_A = aadForItem({ vaultId: "11111111-2222-3333-4444-555555555555", recordId: "item_1" });
const AAD_B = aadForEnvVar({ vaultId: "11111111-2222-3333-4444-555555555555", recordId: "envvar_1" });

async function keyFromBits(bits: Uint8Array): Promise<CryptoKey> {
  return importDataKey(bits);
}

describe("sobre v1 (envelope)", () => {
  it("C-01 round-trip cifrado/descifrado", async () => {
    const dataKey = await keyFromBits(generateDataKey());
    const plaintext = JSON.stringify({ usuario: "ana@example.com", contraseña: "s3cr3t-ñ-✓" });
    const envelope = await encryptToEnvelope(dataKey, plaintext, AAD_A, "abcd1234abcd1234");
    const parsed = envelopeSchema.parse(JSON.parse(JSON.stringify(envelope)));
    expect(parsed.kdf).toBeNull();
    expect(parsed.keyId).toBe("abcd1234abcd1234");
    const decrypted = await decryptFromEnvelope(dataKey, parsed, AAD_A);
    expect(decrypted).toBe(plaintext);
  });

  it("serialización canónica con orden de claves fijo", async () => {
    const dataKey = await keyFromBits(generateDataKey());
    const envelope = await encryptToEnvelope(dataKey, "hola", AAD_A, "abcd1234abcd1234");
    const serialized = serializeEnvelope(envelope);
    const reparsed = parseEnvelope(serialized);
    expect(serializeEnvelope(reparsed)).toBe(serialized);
    expect(Object.keys(JSON.parse(serialized))).toEqual(["v", "alg", "kdf", "nonce", "ct", "aad", "keyId"]);
  });

  it("C-03 alterar 1 bit del ciphertext hace fallar el descifrado", async () => {
    const bits = generateDataKey();
    const dataKey = await keyFromBits(bits);
    const envelope = await encryptToEnvelope(dataKey, "contenido sensible", AAD_A, "abcd1234abcd1234");
    const tampered = { ...envelope, ct: flipBase64Bit(envelope.ct) };
    await expect(decryptFromEnvelope(dataKey, tampered, AAD_A)).rejects.toThrow();
    const tamperedNonce = { ...envelope, nonce: flipBase64Bit(envelope.nonce) };
    await expect(decryptFromEnvelope(dataKey, tamperedNonce, AAD_A)).rejects.toThrow();
  });

  it("C-02 clave incorrecta falla de forma limpia", async () => {
    const correct = await keyFromBits(generateDataKey());
    const wrong = await keyFromBits(generateDataKey());
    const envelope = await encryptToEnvelope(correct, "secreto", AAD_A, "abcd1234abcd1234");
    await expect(decryptFromEnvelope(wrong, envelope, AAD_A)).rejects.toThrow(/clave incorrecta/i);
  });

  it("C-05 AAD anti-sustitución: el sobre de un registro no descifra en otro", async () => {
    const dataKey = await keyFromBits(generateDataKey());
    const envelope = await encryptToEnvelope(dataKey, "dato del item 1", AAD_A, "abcd1234abcd1234");
    // mismo registro en otra bóveda
    const otherVaultAad = aadForItem({ vaultId: "aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee", recordId: "item_1" });
    await expect(decryptFromEnvelope(dataKey, envelope, otherVaultAad)).rejects.toThrow();
    // mismo vault, otro registro
    await expect(decryptFromEnvelope(dataKey, envelope, AAD_B)).rejects.toThrow();
  });
});

/** Invierte un bit del payload base64 (para pruebas de integridad). */
function flipBase64Bit(value: string): string {
  const chars = value.split("");
  const idx = chars.length - 2;
  const current = chars[idx]!;
  chars[idx] = current === "A" ? "B" : "A";
  return chars.join("");
}

describe("C-11 CSPRNG sin sesgo (muestreo por rechazo)", () => {
  it("distribución uniforme en rango no potencia de dos [0,10)", () => {
    const N = 10;
    const samples = 100_000;
    const counts = new Array<number>(N).fill(0);
    for (let i = 0; i < samples; i++) counts[randomInt(N)]! += 1;
    const expected = samples / N;
    const chi2 = counts.reduce((acc, c) => acc + (c - expected) ** 2 / expected, 0);
    // df=9; crítico al 0.1 % ≈ 27.9 — margen amplio para fluctuaciones.
    expect(chi2).toBeLessThan(60);
  });

  it("randomBytes genera longitudes correctas y no constantes", () => {
    const a = randomBytes(32);
    const b = randomBytes(32);
    expect(a.length).toBe(32);
    expect(a).not.toEqual(b);
  });

  it("randomInt rechaza rangos inválidos", () => {
    expect(() => randomInt(0)).toThrow(RangeError);
    expect(() => randomInt(-5)).toThrow(RangeError);
  });
});
