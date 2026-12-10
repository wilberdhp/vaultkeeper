// Cadena de hashes de auditoría (SEC-09) — función pura, sin base de datos.
import { describe, expect, it } from "vitest";
import { canonicalAuditEntry, computeEntryHash, sha256Hex } from "@/lib/audit/hash";

const entry = {
  id: "a1",
  userId: "u1",
  action: "LOGIN_SUCCESS",
  sessionId: null,
  targetType: "session",
  targetId: "s1",
  result: "SUCCESS",
  meta: null,
  deviceFingerprintHash: null,
  ipHash: null,
  createdAtIso: "2026-12-10T00:00:00.000Z",
};

describe("cadena de hashes de auditoría", () => {
  it("hash determinista y sensible a la entrada", () => {
    const h1 = computeEntryHash(null, entry);
    const h2 = computeEntryHash(null, entry);
    expect(h1).toBe(h2);
    expect(h1).toMatch(/^[0-9a-f]{64}$/);
    const h3 = computeEntryHash(h1, { ...entry, id: "a2" });
    expect(h3).not.toBe(h1);
  });

  it("cambiar cualquier campo rompe el hash", () => {
    const base = computeEntryHash(null, entry);
    const tampered = computeEntryHash(null, { ...entry, action: "VAULT_LOCK" });
    expect(tampered).not.toBe(base);
  });

  it("el prevHash forma parte del hash (encadenamiento)", () => {
    const first = computeEntryHash(null, entry);
    const secondWithChain = computeEntryHash(first, { ...entry, id: "a2" });
    const secondWithoutChain = computeEntryHash(null, { ...entry, id: "a2" });
    expect(secondWithChain).not.toBe(secondWithoutChain);
  });

  it("serialización canónica estable ante reordenamiento de propiedades", () => {
    const reordered = {
      createdAtIso: entry.createdAtIso,
      id: entry.id,
      userId: entry.userId,
      action: entry.action,
      sessionId: entry.sessionId,
      targetType: entry.targetType,
      targetId: entry.targetId,
      result: entry.result,
      meta: entry.meta,
      deviceFingerprintHash: entry.deviceFingerprintHash,
      ipHash: entry.ipHash,
    };
    expect(canonicalAuditEntry(reordered)).toBe(canonicalAuditEntry(entry));
  });

  it("sha256Hex coincide con el algoritmo estándar", () => {
    expect(sha256Hex("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });
});
