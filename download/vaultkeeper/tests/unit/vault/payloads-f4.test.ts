// F4-01/02 — Contrato de payloads §9: retrocompatibilidad con los registros
// de F2 y validación estricta de los campos nuevos.
import { describe, expect, it } from "vitest";
import { defaultPayload, parsePayload, payloadSchemas, fieldSpecs, ENVIRONMENTS } from "@/modules/vault/item-payloads";

describe("payloads §9 (F4-02)", () => {
  it("un payload antiguo de F2 (sin campos §9) sigue siendo válido", () => {
    const legacy = { key: "k", service: "s", baseUrl: "https://x", notes: "" };
    expect(() => parsePayload("API_KEY", JSON.stringify(legacy))).not.toThrow();
  });

  it("defaultPayload: campos §9 vacíos y environment sin valor inválido (F7: fix de bug F2)", () => {
    const dp = defaultPayload("API_KEY");
    expect(dp).toHaveProperty("provider", "");
    expect(dp).toHaveProperty("scopes", "");
    // environment es un ENUM opcional: el estado inicial válido es undefined,
    // no "" (que violaría el propio esquema y corrompería el item al hidratar).
    expect(dp.environment).toBeUndefined();
    // y el default resultante debe cumplir el esquema de su tipo
    expect(() => parsePayload("API_KEY", JSON.stringify(dp))).not.toThrow();
  });

  it("acepta un payload completo de API_KEY con §9", () => {
    const full = {
      key: "k",
      service: "s",
      baseUrl: "",
      notes: "",
      provider: "Stripe",
      environment: "PROD",
      scopes: "charges:read, charges:write",
    };
    const parsed = payloadSchemas.API_KEY.parse(JSON.parse(JSON.stringify(full)));
    expect(parsed).toMatchObject({ provider: "Stripe", environment: "PROD" });
  });

  it("rechaza entorno fuera del catálogo", () => {
    const bad = { key: "k", service: "s", notes: "", environment: "PREPROD" };
    expect(payloadSchemas.API_KEY.safeParse(bad).success).toBe(false);
  });

  it("rechaza provider/scopes que exceden el máximo", () => {
    const longProvider = { key: "k", service: "s", notes: "", provider: "x".repeat(121) };
    expect(payloadSchemas.API_KEY.safeParse(longProvider).success).toBe(false);
    const longScopes = { token: "t", service: "s", notes: "", scopes: "x".repeat(501) };
    expect(payloadSchemas.TOKEN.safeParse(longScopes).success).toBe(false);
  });

  it("TECH_CREDENTIAL y SSH_KEY aceptan permissions y environment opcionales", () => {
    expect(() =>
      parsePayload("TECH_CREDENTIAL", JSON.stringify({ host: "h", port: 22, user: "u", password: "p", notes: "", permissions: "rw", environment: "DEV" })),
    ).not.toThrow();
    expect(() =>
      parsePayload("SSH_KEY", JSON.stringify({ publicKey: "a", privateKey: "b", passphrase: "c", notes: "", permissions: "600" })),
    ).not.toThrow();
  });

  it("fieldSpecs: los selects §9 traen el catálogo de entornos y no son sensibles", () => {
    for (const type of ["API_KEY", "TOKEN", "TECH_CREDENTIAL", "SSH_KEY"] as const) {
      const envSpec = fieldSpecs[type].find((s) => s.key === "environment");
      expect(envSpec).toBeDefined();
      expect(envSpec!.type).toBe("select");
      expect(envSpec!.sensitive).toBe(false);
      expect(envSpec!.options).toEqual(ENVIRONMENTS);
    }
    // CREDENTIAL no lleva campos §9 de entorno
    expect(fieldSpecs.CREDENTIAL.find((s) => s.key === "environment")).toBeUndefined();
  });
});
