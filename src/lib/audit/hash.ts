// Cadena de hashes de la auditoría — SECURITY.md SEC-09.
// entryHash = SHA-256(prevHash ‖ entrada_canónica)
// Función PURA (testeable en Node sin base de datos).
import { createHash } from "node:crypto";

export interface AuditEntryData {
  id: string;
  userId: string;
  action: string;
  sessionId?: string | null;
  targetType?: string | null;
  targetId?: string | null;
  result: string;
  meta?: unknown;
  deviceFingerprintHash?: string | null;
  ipHash?: string | null;
  createdAtIso: string;
}

/** Serialización canónica con orden de claves fijo (independiente del objeto). */
export function canonicalAuditEntry(entry: AuditEntryData): string {
  const ordered = {
    id: entry.id,
    userId: entry.userId,
    action: entry.action,
    sessionId: entry.sessionId ?? null,
    targetType: entry.targetType ?? null,
    targetId: entry.targetId ?? null,
    result: entry.result,
    meta: entry.meta ?? null,
    deviceFingerprintHash: entry.deviceFingerprintHash ?? null,
    ipHash: entry.ipHash ?? null,
    createdAtIso: entry.createdAtIso,
  };
  return JSON.stringify(ordered);
}

export function sha256Hex(input: string): string {
  return createHash("sha256").update(input, "utf8").digest("hex");
}

export function computeEntryHash(prevHash: string | null, entry: AuditEntryData): string {
  return sha256Hex((prevHash ?? "") + canonicalAuditEntry(entry));
}
