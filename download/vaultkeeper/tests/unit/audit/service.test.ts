// F7-02 — appendAudit + verifyAuditChain con Prisma simulado: la cadena se
// enlaza con el último hash real y la verificación detecta manipulación
// (criterio F6-03/F7-01 «verificación detecta manipulación»).
import { beforeEach, describe, expect, it, vi } from "vitest";

const txCreateMock = vi.fn();
const txMock = vi.fn();
vi.mock("@/lib/prisma", () => ({
  prisma: {
    $transaction: (fn: (tx: unknown) => Promise<unknown>) =>
      fn({ securityAudit: { findFirst: txMock, create: txCreateMock } }),
    securityAudit: { findMany: vi.fn() },
  },
}));

import { appendAudit, verifyAuditChain } from "@/lib/audit/service";
import { computeEntryHash, type StoredAuditEntry } from "@/lib/audit/hash";
import { prisma } from "@/lib/prisma";

beforeEach(() => {
  txMock.mockReset();
  txCreateMock.mockReset();
  (prisma.securityAudit.findMany as ReturnType<typeof vi.fn>).mockReset();
});

describe("appendAudit", () => {
  it("encadena con el último entryHash existente y guarda prevHash", async () => {
    txMock.mockResolvedValue({ entryHash: "prev-abc" });
    txCreateMock.mockImplementation(async ({ data }: { data: { prevHash: string | null; entryHash: string; id: string } }) => ({
      id: data.id,
      entryHash: data.entryHash,
    }));
    const created = await appendAudit({ userId: "u1", action: "LOGIN_SUCCESS", meta: { windowMinutes: 5 } });
    expect(created.id).toBeDefined();
    expect(created.entryHash).not.toBe("prev-abc");
    // el create recibió prevHash = último hash y un entryHash calculado
    const data = txCreateMock.mock.calls[0]![0] as { data: { prevHash: string | null; entryHash: string } };
    expect(data.data.prevHash).toBe("prev-abc");
    expect(data.data.entryHash).not.toBe(data.data.prevHash);
  });

  it("primera entrada de la tabla: prevHash null", async () => {
    txMock.mockResolvedValue(null);
    txCreateMock.mockImplementation(async ({ data }: { data: { prevHash: string | null; entryHash: string; id: string } }) => ({
      id: data.id,
      entryHash: data.entryHash,
    }));
    const created = await appendAudit({ userId: "u1", action: "SETUP_COMPLETED" });
    expect(created.entryHash).toBeTruthy();
    const data = txCreateMock.mock.calls[0]![0] as { data: { prevHash: string | null; entryHash: string } };
    expect(data.data.prevHash).toBeNull();
  });
});

describe("verifyAuditChain", () => {
  function chain(count: number): StoredAuditEntry[] {
    const entries: StoredAuditEntry[] = [];
    let prev: string | null = null;
    for (let i = 0; i < count; i += 1) {
      const data = {
        id: `id-${i}`,
        userId: "u",
        action: "ITEM_CREATE",
        result: "SUCCESS",
        meta: { i },
        createdAtIso: new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString(),
        prevHash: prev,
      };
      const entryHash = computeEntryHash(prev, data);
      entries.push({ ...data, entryHash });
      prev = entryHash;
    }
    return entries;
  }

  it("cadena íntegra → valid y total correcto", async () => {
    const entries = chain(4);
    (prisma.securityAudit.findMany as ReturnType<typeof vi.fn>).mockResolvedValue(
      entries.map((entry) => ({
        id: entry.id,
        userId: entry.userId,
        action: entry.action,
        sessionId: null,
        targetType: null,
        targetId: null,
        result: entry.result,
        meta: entry.meta,
        deviceFingerprintHash: null,
        ipHash: null,
        prevHash: entry.prevHash,
        entryHash: entry.entryHash,
        createdAt: new Date(entry.createdAtIso),
      })),
    );
    const result = await verifyAuditChain();
    expect(result.valid).toBe(true);
    expect(result.total).toBe(4);
    expect(result.brokenAtIndex).toBeNull();
  });

  it("meta manipulada en la entrada 2 → brokenAtIndex 2", async () => {
    const entries = chain(5);
    const tampered = entries.map((entry, index) =>
      index === 2 ? { ...entry, meta: { i: 999 } } : entry,
    );
    (prisma.securityAudit.findMany as ReturnType<typeof vi.fn>).mockResolvedValue(
      tampered.map((entry) => ({
        ...entry,
        createdAt: new Date(entry.createdAtIso),
      })),
    );
    const result = await verifyAuditChain();
    expect(result.valid).toBe(false);
    expect(result.brokenAtIndex).toBe(2);
  });
});
