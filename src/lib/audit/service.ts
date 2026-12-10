// Servicio de auditoría (servidor) — append-only con cadena de hashes (SEC-09).
// El rol de la aplicación no tiene UPDATE/DELETE sobre SecurityAudit (SECURITY.md §9).
import { prisma } from "@/lib/prisma";
import { computeEntryHash } from "./hash";
import type { AuditActionName } from "./types";

export interface AuditInput {
  userId: string;
  action: AuditActionName;
  targetType?: string | null;
  targetId?: string | null;
  result?: "SUCCESS" | "FAILURE";
  sessionId?: string | null;
  /** Solo datos no sensibles: contadores, formatos, ids. Nada de valores. */
  meta?: Record<string, string | number | boolean> | null;
  deviceFingerprintHash?: string | null;
  ipHash?: string | null;
}

/** Añade una entrada encadenada. Transacción + relectura del último hash para
 * minimizar carreras (aplicación de un solo propietario: riesgo bajo). */
export async function appendAudit(input: AuditInput): Promise<{ id: string; entryHash: string }> {
  return prisma.$transaction(async (tx) => {
    const last = await tx.securityAudit.findFirst({
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      select: { entryHash: true },
    });
    const createdAt = new Date();
    const id = crypto.randomUUID();
    const entryHash = computeEntryHash(last?.entryHash ?? null, {
      id,
      userId: input.userId,
      action: input.action,
      sessionId: input.sessionId ?? null,
      targetType: input.targetType ?? null,
      targetId: input.targetId ?? null,
      result: input.result ?? "SUCCESS",
      meta: input.meta ?? null,
      deviceFingerprintHash: input.deviceFingerprintHash ?? null,
      ipHash: input.ipHash ?? null,
      createdAtIso: createdAt.toISOString(),
    });
    const created = await tx.securityAudit.create({
      data: {
        id,
        userId: input.userId,
        action: input.action,
        sessionId: input.sessionId,
        targetType: input.targetType,
        targetId: input.targetId,
        result: input.result ?? "SUCCESS",
        meta: input.meta ?? undefined,
        deviceFingerprintHash: input.deviceFingerprintHash,
        ipHash: input.ipHash,
        prevHash: last?.entryHash ?? null,
        entryHash,
        createdAt,
      },
      select: { id: true, entryHash: true },
    });
    return created;
  });
}

export interface ChainVerification {
  valid: boolean;
  total: number;
  /** Índice (0-based) de la primera entrada cuya cadena no cuadra. */
  brokenAtIndex: number | null;
}

/** Verificación de la cadena completa (endpoint GET /api/v1/audit?verify=1). */
export async function verifyAuditChain(maxEntries = 10_000): Promise<ChainVerification> {
  const entries = await prisma.securityAudit.findMany({
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    take: maxEntries,
  });
  let prevHash: string | null = null;
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i]!;
    const expected = computeEntryHash(prevHash, {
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
      createdAtIso: entry.createdAt.toISOString(),
    });
    if (entry.prevHash !== prevHash || entry.entryHash !== expected) {
      return { valid: false, total: entries.length, brokenAtIndex: i };
    }
    prevHash = entry.entryHash;
  }
  return { valid: true, total: entries.length, brokenAtIndex: null };
}
