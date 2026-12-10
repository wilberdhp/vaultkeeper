// F4-04 — Pruebas del módulo de alertas: límites de expiración/rotación,
// reutilización de valores y score de la bóveda. Todo puro y determinista.
import { describe, expect, it } from "vitest";
import {
  expiryState,
  rotationState,
  collectAlerts,
  reusedPasswordGroups,
  staleSecretIds,
  vaultScore,
} from "@/modules/security/alerts";
import type { VaultItemDecrypted } from "@/stores/vault-types";
import type { ItemType } from "@/modules/vault/item-payloads";

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 5, 15); // 2026-06-15

function item(partial: Partial<VaultItemDecrypted> & { id: string }): VaultItemDecrypted {
  return {
    itemType: "CREDENTIAL" as ItemType,
    title: partial.id,
    payload: {},
    favorite: false,
    categoryId: null,
    folderId: null,
    projectId: null,
    tagIds: [],
    lastPasswordChange: null,
    expiresAt: null,
    createdAt: new Date(NOW),
    updatedAt: new Date(NOW),
    deleted: false,
    deletedAt: null,
    ...partial,
  };
}

describe("expiryState (F4-04)", () => {
  it("sin fecha → none", () => {
    expect(expiryState(null, NOW)).toBe("none");
  });
  it("fecha pasada → expired (el mismo día cuenta como vencido)", () => {
    expect(expiryState(new Date(NOW - 1), NOW)).toBe("expired");
    expect(expiryState(new Date(NOW - 30 * DAY), NOW)).toBe("expired");
  });
  it("dentro de la ventana de 30 días → soon", () => {
    expect(expiryState(new Date(NOW + 30 * DAY), NOW)).toBe("soon");
    expect(expiryState(new Date(NOW + 1), NOW)).toBe("soon");
  });
  it("más allá de la ventana → ok", () => {
    expect(expiryState(new Date(NOW + 31 * DAY), NOW)).toBe("ok");
    expect(expiryState(new Date(NOW + 365 * DAY), NOW)).toBe("ok");
  });
});

describe("rotationState (F4-04)", () => {
  it("sin rotación registrada → none", () => {
    expect(rotationState(null, NOW)).toBe("none");
  });
  it("90 días exactos → ok; un día más → overdue", () => {
    expect(rotationState(new Date(NOW - 90 * DAY), NOW)).toBe("ok");
    expect(rotationState(new Date(NOW - 91 * DAY), NOW)).toBe("overdue");
  });
  it("rotación reciente → ok", () => {
    expect(rotationState(new Date(NOW - 1 * DAY), NOW)).toBe("ok");
  });
});

describe("collectAlerts", () => {
  it("clasifica y ordena, ignorando la papelera", () => {
    const alerts = collectAlerts(
      [
        item({ id: "a", expiresAt: new Date(NOW - DAY), lastPasswordChange: new Date(NOW - 100 * DAY) }),
        item({ id: "b", expiresAt: new Date(NOW + 10 * DAY) }),
        item({ id: "c", expiresAt: new Date(NOW + 10 * DAY), deleted: true }),
        item({ id: "d", lastPasswordChange: new Date(NOW - 200 * DAY) }),
        item({ id: "e", expiresAt: new Date(NOW + 100 * DAY) }),
      ],
      NOW,
    );
    expect(alerts.expired.map((a) => a.itemId)).toEqual(["a"]);
    expect(alerts.expiringSoon.map((a) => a.itemId)).toEqual(["b"]);
    // ordenado por fecha ascendente: la rotación más antigua primero
    expect(alerts.rotationOverdue.map((a) => a.itemId)).toEqual(["d", "a"]);
  });
});

describe("reusedPasswordGroups", () => {
  it("agrupa solo valores idénticos no vacíos y jamás devuelve el valor", () => {
    const groups = reusedPasswordGroups([
      item({ id: "1", itemType: "CREDENTIAL", payload: { password: "secreto1" } }),
      item({ id: "2", itemType: "CREDENTIAL", payload: { password: "secreto1" } }),
      item({ id: "3", itemType: "CREDENTIAL", payload: { password: "otro" } }),
      item({ id: "4", itemType: "CREDENTIAL", payload: { password: "" } }),
      item({ id: "5", itemType: "API_KEY", payload: { key: "secreto1" } }),
      item({ id: "6", itemType: "SECURE_NOTE", payload: { text: "secreto1" } }),
    ]);
    expect(groups).toHaveLength(1);
    // la API_KEY con la misma clave también entra en el grupo
    expect(groups[0]!.itemIds.sort()).toEqual(["1", "2", "5"]);
    expect(JSON.stringify(groups)).not.toContain("secreto1");
  });
});

describe("staleSecretIds", () => {
  it("usa lastPasswordChange o createdAt y solo tipos con valor secreto", () => {
    const ids = staleSecretIds(
      [
        item({ id: "old", lastPasswordChange: new Date(NOW - 91 * DAY), payload: { password: "x" } }),
        item({ id: "fresh", lastPasswordChange: new Date(NOW - 10 * DAY), payload: { password: "x" } }),
        item({ id: "fallback", createdAt: new Date(NOW - 200 * DAY), payload: { password: "x" } }),
        item({ id: "note", itemType: "SECURE_NOTE", createdAt: new Date(NOW - 200 * DAY) }),
      ],
      NOW,
    );
    expect(ids.has("old")).toBe(true);
    expect(ids.has("fresh")).toBe(false);
    expect(ids.has("fallback")).toBe(true);
    expect(ids.has("note")).toBe(false);
  });
});

describe("vaultScore", () => {
  it("100 sin factores", () => {
    const empty = new Set<string>();
    expect(vaultScore({ weak: empty, reused: empty, stale: empty, expired: empty, overdue: empty }).score).toBe(100);
  });
  it("cada registro afectado único resta 5, con suelo en 0", () => {
    const score = vaultScore({
      weak: new Set(["1", "2"]),
      reused: new Set(["2", "3"]), // "2" ya contaba: afectados = {1,2,3}
      stale: new Set([]),
      expired: new Set(["4"]),
      overdue: new Set([]),
    });
    expect(score.affectedIds.size).toBe(4);
    expect(score.score).toBe(100 - 20);
  });
  it("el suelo es 0 aunque haya muchísimos afectados", () => {
    const many = new Set(Array.from({ length: 50 }, (_, i) => String(i)));
    expect(vaultScore({ weak: many, reused: new Set(), stale: new Set(), expired: new Set(), overdue: new Set() }).score).toBe(0);
  });
});
