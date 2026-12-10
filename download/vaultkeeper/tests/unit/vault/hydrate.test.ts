// F7-02 — Hidratación del bundle (aislamiento de corruptos) y payloads por
// tipo de item (parse estricto, defaultPayload con claves correctas).
import { describe, expect, it } from "vitest";
import { encryptToEnvelope, generateDataKey, importDataKey } from "@/modules/crypto/keys";
import { serializeEnvelope } from "@/modules/crypto/envelope";
import { aadForItem } from "@/modules/crypto/aad";
import { hydrateBundle } from "@/modules/vault/hydrate";
import { defaultPayload, parsePayload, ITEM_TYPES, type ItemType } from "@/modules/vault/item-payloads";
import type { VaultBundle } from "@/types/vault";

const VAULT = "vault-hydrate";
const ITEM_AAD = aadForItem({ vaultId: VAULT, recordId: "i1" });

async function envelopeFor(value: string, dataKey: CryptoKey, recordId: string): Promise<string> {
  return serializeEnvelope(await encryptToEnvelope(dataKey, value, aadForItem({ vaultId: VAULT, recordId }), "key-1"));
}

function bundleWith(itemOverrides: Partial<VaultBundle["items"][number]>): VaultBundle {
  return {
    vault: { vaultId: VAULT, autoLockMinutes: 5, clipboardSeconds: 30, createdAt: "2026-01-01T00:00:00.000Z" },
    items: [
      {
        id: "i1",
        itemType: "CREDENTIAL",
        titleEnc: "",
        payloadEnc: "",
        favorite: false,
        categoryId: null,
        folderId: null,
        projectId: null,
        tagIds: [],
        lastPasswordChange: null,
        expiresAt: null,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
        deleted: false,
        deletedAt: null,
        ...itemOverrides,
      },
    ],
    categories: [{ id: "c1", systemKey: null, nameEnc: "", sortOrder: 0 }],
    folders: [],
    tags: [],
    projects: [],
    environments: [],
    envVars: [],
    keys: [],
  } as unknown as VaultBundle;
}

describe("hydrateBundle", () => {
  it("descifra items y aísla los corruptos contándolos (categoría con AAD ajeno)", async () => {
    const dataKey = await importDataKey(generateDataKey());
    const bundle = bundleWith({
      titleEnc: await envelopeFor("GitHub", dataKey, "i1"),
      payloadEnc: await envelopeFor(JSON.stringify({ username: "ada", password: "x", url: "", notes: "" }), dataKey, "i1"),
    });
    // categoría corrupta (AAD de otro registro): se aísla y NO se publica
    bundle.categories[0]!.nameEnc = await envelopeFor("Trabajo", dataKey, "otro");
    const hydrated = await hydrateBundle(bundle, dataKey);
    expect(hydrated.items[0]!.title).toBe("GitHub");
    expect(hydrated.items[0]!.payload).toEqual({ username: "ada", password: "x", url: "", notes: "" });
    expect(hydrated.corruptCount).toBe(1);
    expect(hydrated.categories).toHaveLength(0);
  });

  it("item con payload que no cumple el esquema del tipo cuenta como corrupto", async () => {
    const dataKey = await importDataKey(generateDataKey());
    const bundle = bundleWith({
      titleEnc: await envelopeFor("Roto", dataKey, "i1"),
      payloadEnc: await envelopeFor(JSON.stringify({ username: 42 }), dataKey, "i1"),
    });
    bundle.categories[0]!.nameEnc = await envelopeFor("Trabajo", dataKey, "cat:c1");
    const hydrated = await hydrateBundle(bundle, dataKey);
    expect(hydrated.items).toHaveLength(0);
    expect(hydrated.categories[0]!.name).toBe("Trabajo");
    expect(hydrated.corruptCount).toBe(1);
  });

  it("proyectos, entornos CUSTOM y variables se descifran con sus AAD dedicados", async () => {
    const dataKey = await importDataKey(generateDataKey());
    const bundle = bundleWith({
      titleEnc: await envelopeFor("GitHub", dataKey, "i1"),
      payloadEnc: await envelopeFor(JSON.stringify({ username: "ada", password: "x", url: "", notes: "" }), dataKey, "i1"),
    });
    bundle.categories[0]!.nameEnc = await envelopeFor("Trabajo", dataKey, "cat:c1");
    bundle.projects = [
      {
        id: "p1",
        nameEnc: await envelopeFor("VaultKeeper", dataKey, "proj:p1"),
        descriptionEnc: await envelopeFor("Bóveda", dataKey, "proj:p1"),
        repoUrlEnc: null,
        techStackEnc: null,
        pathEnc: null,
        notesEnc: null,
        createdAt: "2026-01-01T00:00:00.000Z",
      },
    ] as VaultBundle["projects"];
    bundle.environments = [
      {
        id: "e1",
        projectId: "p1",
        envType: "CUSTOM",
        customNameEnc: await envelopeFor("staging-eu", dataKey, "env:e1"),
        createdAt: "2026-01-01T00:00:00.000Z",
      },
    ] as VaultBundle["environments"];
    bundle.envVars = [
      {
        id: "v1",
        environmentId: "e1",
        nameEnc: await envelopeFor("API_TOKEN", dataKey, "var:v1"),
        valueEnc: await envelopeFor("tok-1", dataKey, "var:v1"),
        descriptionEnc: null,
        varType: "STRING",
        classification: "SECRET",
        required: true,
        status: "ACTIVE",
        rotatedAt: null,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
      {
        id: "v2",
        environmentId: "e1",
        nameEnc: await envelopeFor("CORRUPTA", dataKey, "otro"),
        valueEnc: await envelopeFor("x", dataKey, "otro"),
        descriptionEnc: null,
        varType: "STRING",
        classification: "SECRET",
        required: false,
        status: "ACTIVE",
        rotatedAt: null,
        createdAt: "2026-01-01T00:00:00.000Z",
        updatedAt: "2026-01-01T00:00:00.000Z",
      },
    ] as VaultBundle["envVars"];
    const hydrated = await hydrateBundle(bundle, dataKey);
    expect(hydrated.projects[0]!.name).toBe("VaultKeeper");
    expect(hydrated.projects[0]!.description).toBe("Bóveda");
    expect(hydrated.environments[0]!.customName).toBe("staging-eu");
    expect(hydrated.envVars[0]!.name).toBe("API_TOKEN");
    expect(hydrated.envVars[0]!.value).toBe("tok-1");
    // la variable corrupta se aísla y se cuenta
    expect(hydrated.envVars).toHaveLength(1);
    expect(hydrated.corruptCount).toBe(1);
  });
});

describe("item-payloads", () => {
  it("todos los tipos tienen defaultPayload válido para su esquema", () => {
    for (const type of ITEM_TYPES) {
      const payload = defaultPayload(type as ItemType);
      expect(() => parsePayload(type as ItemType, JSON.stringify(payload))).not.toThrow();
    }
  });

  it("parsePayload rechaza JSON inválido y campos fuera de esquema", () => {
    expect(() => parsePayload("CREDENTIAL", "no-json")).toThrow();
    expect(() => parsePayload("CREDENTIAL", JSON.stringify({ username: "a" }))).toThrow(); // faltan campos requeridos
  });

  it("campos de contraseña/valor secreto definidos por tipo", () => {
    expect(ITEM_TYPES).toContain("TECH_CREDENTIAL");
    expect(defaultPayload("SECURE_NOTE")).toHaveProperty("text");
  });
});
