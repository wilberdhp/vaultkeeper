// F7-02 — Ramas de guarda (validation fails) de los módulos críticos: sobres
// con nonce/kdf/keyId inválidos, límites de random/password, utilidades de
// rate-limit y dotenv (serialización de variables).
import { describe, expect, it } from "vitest";
import { assertDataEnvelope, assertWrappedKeyEnvelope, parseEnvelope } from "@/modules/crypto/envelope";
import { decryptFromEnvelope, importDataKey, generateDataKey, VDK_LENGTH_BYTES } from "@/modules/crypto/keys";
import { deriveKek, kdfParamsToJson, newKdfParams } from "@/modules/crypto/kdf";
import { randomBytes } from "@/modules/crypto/random";
import { generatePassword, strengthLabel } from "@/modules/generator/password";
import { clientKey, rateLimit, registerFailure, resetKey } from "@/lib/security/rate-limit";
import { toSerializable } from "@/modules/env/dotenv";


describe("guardas de sobres", () => {
  it("assertWrappedKeyEnvelope rechaza kdf nulo; assertDataEnvelope rechaza kdf no nulo", () => {
    const wrapped = { v: 1, alg: "A256GCM", nonce: "AAAA", ct: "AAAA", tag: "AAAA", keyId: null, aad: "w", kdf: null };
    expect(() => assertWrappedKeyEnvelope(wrapped as never)).toThrow(/parámetros KDF/);
    const withKdf = { ...wrapped, kdf: { alg: "argon2id", m: 47104, t: 1, p: 1, salt: "AAAAAAAAAAAAAAAAAAAAAA==" } };
    expect(() => assertDataEnvelope(withKdf as never)).toThrow(/parámetros KDF/);
    expect(() => assertDataEnvelope({ ...withKdf, kdf: null, keyId: null } as never)).toThrow(/keyId/);
  });

  it("decryptFromEnvelope rechaza nonces que pasan el esquema pero no son de 96 bits", async () => {
    const key = await importDataKey(generateDataKey());
    // 20 chars base64 = 15 bytes: supera min-16 del esquema, falla el check de 12 bytes
    const badNonce = parseEnvelope(
      JSON.stringify({ v: 1, alg: "AES-256-GCM", nonce: "AAAAAAAAAAAAAAAAAAAA", ct: "AAAA", tag: "AAAAAAAAAAAAAAAAAAAAAA==", keyId: "k1", aad: "x", kdf: null }),
    );
    await expect(decryptFromEnvelope(key, badNonce, "x")).rejects.toThrow(/96 bits/);
  });
});

describe("guardas de kdf y claves", () => {
  it("deriveKek rechaza salts < 128 bits; kdfParamsToJson serializa plano", async () => {
    await expect(deriveKek("x", { ...newKdfParams(), salt: "AAAAAAAAAAA=" })).rejects.toThrow(/128 bits/);
    const params = newKdfParams();
    const flat = kdfParamsToJson(params);
    expect(Object.keys(flat).sort()).toEqual(["alg", "m", "p", "salt", "t"]);
  });

  it("importDataKey exige exactamente 32 bytes", async () => {
    await expect(importDataKey(new Uint8Array(16))).rejects.toThrow(/32 bytes/);
    expect(VDK_LENGTH_BYTES).toBe(32);
  });
});

describe("guardas de random y generador", () => {
  it("randomBytes rechaza longitudes inválidas", () => {
    for (const bad of [0, -4, 1.5, 2 ** 21 + 1]) {
      expect(() => randomBytes(bad)).toThrow(RangeError);
    }
    expect(randomBytes(16).length).toBe(16);
  });

  it("generatePassword rechaza longitudes fuera de rango y genera del tamaño pedido", () => {
    const allSets = { lower: true, upper: true, digits: true, symbols: true, excludeAmbiguous: false };
    expect(() => generatePassword({ length: 5, ...allSets })).toThrow(/longitud/);
    expect(() => generatePassword({ length: 300, ...allSets })).toThrow(/longitud/);
    const password = generatePassword({ length: 16, ...allSets });
    expect(password).toHaveLength(16);
  });

  it("strengthLabel recorre todas las categorías", () => {
    const t = (key: string): string => key;
    expect(strengthLabel(10, t)).toBe("gen.strength.veryWeak");
    expect(strengthLabel(50, t)).toBe("gen.strength.weak");
    expect(strengthLabel(70, t)).toBe("gen.strength.fair");
    expect(strengthLabel(100, t)).toBe("gen.strength.strong");
    expect(strengthLabel(140, t)).toBe("gen.strength.excellent");
  });
});

describe("rate-limit: utilidades de bloqueo", () => {
  it("registerFailure solo castiga buckets existentes; resetKey libera", () => {
    const key = `rf-${crypto.randomUUID()}`;
    registerFailure(key); // bucket inexistente: no-op sin crash
    rateLimit(key, 5, 60);
    registerFailure(key);
    const blocked = rateLimit(key, 5, 60);
    expect(blocked.allowed).toBe(false);
    resetKey(key);
    expect(rateLimit(key, 5, 60).allowed).toBe(true);
  });

  it("clientKey usa la primera IP o 'local'", () => {
    expect(clientKey("/api/v1/setup", "198.51.100.2, 10.0.0.9")).toBe("/api/v1/setup:198.51.100.2");
    expect(clientKey("/api/v1/setup", null)).toBe("/api/v1/setup:local");
  });
});

describe("dotenv: toSerializable", () => {
  const vars = [
    { id: "a", name: "A", value: "1", status: "ACTIVE" },
    { id: "b", name: "B", value: "2", status: "DELETED" },
    { id: "c", name: "C", value: "3", status: "ACTIVE" },
  ] as Parameters<typeof toSerializable>[0];

  it("filtra por estado activo y, si se pide, por ids seleccionados", () => {
    expect(toSerializable(vars).map((v) => v.name)).toEqual(["A", "C"]);
    expect(toSerializable(vars, new Set(["c"])).map((v) => v.name)).toEqual(["C"]);
    expect(toSerializable(vars, new Set())).toEqual([]);
  });
});
