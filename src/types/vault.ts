// Tipos compartidos de la bóveda (contratos cliente/servidor).
import type { KdfParams } from "@/modules/crypto/kdf";

export interface VaultMeta {
  vaultId: string;
  cryptoVersion: string;
  autoLockMinutes: number;
  clipboardSeconds: number;
}

export interface VaultKeyDto {
  keyId: string;
  keyType: "PASSWORD" | "RECOVERY";
  status: "ACTIVE" | "RETIRED";
  /** Sobre v1 completo (JSON serializado). */
  wrapped: string;
  kdfParams: KdfParams;
  createdAt: string;
}

export interface VaultBundle {
  vault: VaultMeta;
  keys: VaultKeyDto[];
  // Fase 2+ añadirá items/projects/envVars/versions aquí (ADR-05).
  items: unknown[];
  projects: unknown[];
  envVars: unknown[];
  versions: unknown[];
}

export interface AuditEntryDto {
  id: string;
  action: string;
  targetType: string | null;
  targetId: string | null;
  result: string;
  meta: Record<string, string | number | boolean> | null;
  createdAt: string;
}
