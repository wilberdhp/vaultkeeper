// F2-02 — Métricas del dashboard a partir de items descifrados.
import { describe, expect, it } from "vitest";
import {
  dashboardIndicators,
  passwordAgeBuckets,
  activityByMonth,
  topCategories,
  expirySoon,
} from "@/modules/vault/aging";
import type { VaultItemDecrypted, DecryptedCategory } from "@/stores/vault-types";
import type { ItemPayload, ItemType } from "@/modules/vault/item-payloads";

const DAY = 24 * 60 * 60 * 1000;

function makeItem(overrides: Partial<VaultItemDecrypted> & { itemType: ItemType; payload?: ItemPayload }): VaultItemDecrypted {
  const now = new Date();
  return {
    id: overrides.id ?? crypto.randomUUID(),
    itemType: overrides.itemType,
    title: overrides.title ?? "item",
    payload: overrides.payload ?? { password: "x" },
    favorite: overrides.favorite ?? false,
    categoryId: overrides.categoryId ?? null,
    folderId: overrides.folderId ?? null,
    projectId: overrides.projectId ?? null,
    tagIds: overrides.tagIds ?? [],
    lastPasswordChange: overrides.lastPasswordChange ?? null,
    expiresAt: overrides.expiresAt ?? null,
    createdAt: overrides.createdAt ?? new Date(now.getTime() - 10 * DAY),
    updatedAt: overrides.updatedAt ?? new Date(now.getTime() - 1 * DAY),
    deleted: overrides.deleted ?? false,
    deletedAt: overrides.deletedAt ?? null,
  };
}

describe("indicadores del dashboard (F2-02)", () => {
  it("cuenta por tipo y excluye papelera", () => {
    const items = [
      makeItem({ itemType: "CREDENTIAL" }),
      makeItem({ itemType: "CREDENTIAL", favorite: true }),
      makeItem({ itemType: "API_KEY" }),
      makeItem({ itemType: "SECURE_NOTE", deleted: true }),
    ];
    const indicators = dashboardIndicators(items);
    expect(indicators.totalItems).toBe(3);
    expect(indicators.credentials).toBe(2);
    expect(indicators.keysAndTokens).toBe(1);
    expect(indicators.notes).toBe(0);
    expect(indicators.favorites).toBe(1);
    expect(indicators.envVariables).toBe(0); // Fase 5: honesto
  });

  it("marca contraseñas sin rotar >90 días (usa createdAt como fallback)", () => {
    const fresh = makeItem({ itemType: "CREDENTIAL" });
    const stale = makeItem({ itemType: "CREDENTIAL", createdAt: new Date(Date.now() - 120 * DAY) });
    const withoutPassword = makeItem({ itemType: "SECURE_NOTE", payload: { text: "hola" } });
    const indicators = dashboardIndicators([fresh, stale, withoutPassword]);
    expect(indicators.stalePasswords).toBe(1);
  });

  it("buckets de edad de contraseñas", () => {
    const items = [
      makeItem({ itemType: "CREDENTIAL" }), // 10 días → <30
      makeItem({ itemType: "CREDENTIAL", createdAt: new Date(Date.now() - 60 * DAY) }), // 30–90
      makeItem({ itemType: "CREDENTIAL", createdAt: new Date(Date.now() - 120 * DAY) }), // 90–180
      makeItem({ itemType: "CREDENTIAL", createdAt: new Date(Date.now() - 300 * DAY) }), // >180
      makeItem({ itemType: "SECURE_NOTE", payload: { text: "n/a" } }), // sin contraseña
    ];
    const buckets = passwordAgeBuckets(items);
    expect(buckets.map((b) => b.count)).toEqual([1, 1, 1, 1]);
  });

  it("actividad por mes y top categorías", () => {
    const now = new Date();
    const items = [
      makeItem({ itemType: "CREDENTIAL", createdAt: now, updatedAt: now }),
      makeItem({ itemType: "CREDENTIAL", createdAt: now, updatedAt: now, categoryId: "c1" }),
      makeItem({ itemType: "CREDENTIAL", createdAt: new Date(now.getFullYear(), now.getMonth() - 1, 3) }),
    ];
    const activity = activityByMonth(items, 3);
    expect(activity[activity.length - 1]!.created).toBe(2);
    expect(activity[activity.length - 2]!.created).toBe(1);

    const categories: DecryptedCategory[] = [
      { id: "c1", systemKey: null, name: "Personal", sortOrder: 0 },
      { id: "c2", systemKey: "BANKING", name: null, sortOrder: 1 },
    ];
    const top = topCategories(items, categories, (c) => c.name ?? "");
    expect(top[0]).toEqual({ name: "Personal", count: 1 });
  });

  it("expiración próxima (30 días)", () => {
    const soon = makeItem({ itemType: "TOKEN", expiresAt: new Date(Date.now() + 10 * DAY) });
    const far = makeItem({ itemType: "TOKEN", expiresAt: new Date(Date.now() + 200 * DAY) });
    expect(expirySoon([soon, far]).map((i) => i.id)).toEqual([soon.id]);
  });
});
