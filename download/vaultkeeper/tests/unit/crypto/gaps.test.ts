// F7-02 — Ramas restantes de cripto: sobres inválidos, KDF (hash de cuenta
// Argon2id), AADs dedicados, envolturas y coherencia AAD de vault-flows.
import { describe, expect, it } from "vitest";
import { assertDataEnvelope, assertWrappedKeyEnvelope, CRYPTO_VERSION, kdfParamsSchema, parseEnvelope, serializeEnvelope } from "@/modules/crypto/envelope";
import { hashAccountPassword, verifyAccountPassword, deriveKek, newKdfParams } from "@/modules/crypto/kdf";
import { aadForBackup, aadForEnvVar, aadForItem, aadForSecretVersion, aadForWrappedKey, isAadFor } from "@/modules/crypto/aad";
import { generateDataKey, importDataKey, parseWrappedKey, serializeWrappedKey, wrapDataKey, unwrapDataKey } from "@/modules/crypto/keys";
import { wrappedKeyAadMatches } from "@/modules/crypto/vault-flows";

const VAULT = "vault-1";

describe("envelope", () => {
  it("crypto version es 1 y kdfParams rechaza salt corta", () => {
    expect(CRYPTO_VERSION).toBe(1);
    expect(kdfParamsSchema.safeParse({ alg: "argon2id", m: 47104, t: 1, p: 1, salt: "AAAA" }).success).toBe(false);
    expect(kdfParamsSchema.safeParse({ alg: "argon2id", m: 47104, t: 1, p: 1, salt: "AAAAAAAAAAAAAAAAAAAAAA==" }).success).toBe(true);
  });

  it("parseEnvelope rechaza JSON inválido y sobre con versión desconocida", () => {
    expect(() => parseEnvelope("no-json")).toThrow();
    expect(() => parseEnvelope("null")).toThrow();
    expect(() => serializeEnvelope(parseEnvelope(JSON.stringify({ v: 99, alg: "A256GCM", nonce: "AAAA", ct: "AAAA", tag: "AAAA", keyId: "k" })))).toThrow();
  });

  it("assertDataEnvelope exige keyId; assertWrappedKeyEnvelope exige keyId null", () => {
    const dataEnvelope = { v: 1, alg: "AES-256-GCM", nonce: "AAAA", ct: "AAAA", tag: "AAAA", keyId: "k1", aad: "item:1", kdf: null } as const;
    expect(() => assertDataEnvelope({ ...dataEnvelope, keyId: null })).toThrow();
    const wrappedEnvelope = { v: 1, alg: "AES-256-GCM", nonce: "AAAA", ct: "AAAA", tag: "AAAA", keyId: null, aad: "wrap:1", kdf: { alg: "argon2id", m: 47104, t: 1, p: 1, salt: "AAAAAAAAAAAAAAAAAAAAAA==" } };
    const params = assertWrappedKeyEnvelope(wrappedEnvelope as never);
    expect(params.alg).toBe("argon2id");
    expect(() => assertWrappedKeyEnvelope({ ...wrappedEnvelope, keyId: "k1" } as never)).toThrow();
    expect(() => assertDataEnvelope(wrappedEnvelope as never)).toThrow();
  });
});

describe("kdf (hash de cuenta y errores)", () => {
  it("hashAccountPassword round-trip y verificación con contraseña errónea", async () => {
    const hash = await hashAccountPassword("cuenta-segura-2026");
    expect(hash).not.toContain("cuenta-segura");
    expect(await verifyAccountPassword("cuenta-segura-2026", hash)).toBe(true);
    expect(await verifyAccountPassword("otra-contraseña", hash)).toBe(false);
  });

  it("deriveKek rechaza algoritmo desconocido", async () => {
    const params = newKdfParams();
    await expect(deriveKek("x", { ...params, alg: "pbkdf2" as never })).rejects.toThrow(/algoritmo/);
  });
});

describe("aad", () => {
  it("cada dominio tiene su prefijo versionado y isAadFor discrimina", () => {
    expect(aadForItem({ vaultId: VAULT, recordId: "r1" })).toBe(`vk:v1:vault:${VAULT}:item:r1`);
    expect(aadForEnvVar({ vaultId: VAULT, recordId: "v1" })).toBe(`vk:v1:vault:${VAULT}:envvar:v1`);
    expect(aadForSecretVersion({ vaultId: VAULT, recordId: "s1" })).toBe(`vk:v1:vault:${VAULT}:sversion:s1`);
    expect(aadForBackup({ vaultId: VAULT, recordId: "b1" })).toBe(`vk:v1:backup:${VAULT}:b1`);
    expect(aadForWrappedKey({ vaultId: VAULT, recordId: "k1" }, "PASSWORD")).toBe(`vk:v1:vault:${VAULT}:vkey:k1:wrap:PASSWORD`);
    expect(isAadFor(aadForItem({ vaultId: VAULT, recordId: "r1" }), aadForItem({ vaultId: VAULT, recordId: "r1" }))).toBe(true);
    expect(isAadFor(aadForItem({ vaultId: VAULT, recordId: "r1" }), aadForEnvVar({ vaultId: VAULT, recordId: "r1" }))).toBe(false);
    expect(isAadFor("cualquier-cosa", aadForItem({ vaultId: VAULT, recordId: "r1" }))).toBe(false);
  });
});

describe("keys / envolturas", () => {
  it("generateDataKey produce 32 bytes y wrap/unwrap round-trip", async () => {
    const raw = generateDataKey();
    expect(raw.length).toBe(32);
    const wrapped = await wrapDataKey(raw, "key-1", "PASSWORD", "maestra-de-prueba-2026", VAULT);
    const unwrapped = await unwrapDataKey(wrapped, "maestra-de-prueba-2026", VAULT);
    expect(unwrapped).toEqual(raw);
    await expect(unwrapDataKey(wrapped, "maestra-incorrecta-99", VAULT)).rejects.toThrow();
  });

  it("parse/serialize wrapped round-trip", async () => {
    const raw = generateDataKey();
    const wrapped = await wrapDataKey(raw, "key-1", "RECOVERY", "clave-recuperacion-2026", VAULT);
    const json = serializeWrappedKey(wrapped);
    const parsed = parseWrappedKey(json, "key-1", "RECOVERY");
    expect(parsed.keyId).toBe("key-1");
    expect(parsed.envelope).toEqual(wrapped.envelope);
    expect(wrappedKeyAadMatches(parsed, VAULT)).toBe(true);
    expect(wrappedKeyAadMatches(parsed, "otra-bóveda")).toBe(false);
  });

  it("importDataKey produce clave no extraíble (extractable=false)", async () => {
    const key = await importDataKey(generateDataKey());
    await expect(crypto.subtle.exportKey("raw", key)).rejects.toThrow();
  });
});
