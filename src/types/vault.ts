// Tipos compartidos de la bóveda (contratos cliente/servidor).
// Los campos Enc son sobres v1 (JSON serializado): el servidor valida
// estructura pero no interpreta contenido.
import type { KdfParams } from "@/modules/crypto/kdf";
import type { ItemType } from "@/modules/vault/item-payloads";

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
  wrapped: string;
  kdfParams: KdfParams;
  createdAt: string;
}

export interface ItemDto {
  id: string;
  itemType: ItemType;
  titleEnc: string;
  payloadEnc: string;
  favorite: boolean;
  categoryId: string | null;
  folderId: string | null;
  /** F4-05: enlace secreto ↔ proyecto. */
  projectId: string | null;
  tagIds: string[];
  keyId: string;
  lastPasswordChange: string | null;
  expiresAt: string | null;
  createdAt: string;
  updatedAt: string;
  deleted: boolean;
  deletedAt: string | null;
}

export interface CategoryDto {
  id: string;
  systemKey: string | null;
  nameEnc: string | null;
  sortOrder: number;
}

export interface FolderDto {
  id: string;
  nameEnc: string;
  createdAt: string;
}

export interface TagDto {
  id: string;
  nameEnc: string;
  color: string | null;
}

/** F4-05 — Proyecto (nombre cifrado). El CRUD completo llega en F5-01. */
export interface ProjectDto {
  id: string;
  nameEnc: string;
  createdAt: string;
}

export interface VersionDto {
  id: string;
  vaultItemId: string;
  versionNo: number;
  changeReason: "CREATE" | "EDIT" | "DELETE" | "ROTATE" | "RESTORE";
  /** Snapshot del título (sobre v1) — nullable por compatibilidad. */
  titleEnc: string | null;
  payloadEnc: string;
  keyId: string;
  createdAt: string;
}

export interface VaultBundle {
  vault: VaultMeta;
  keys: VaultKeyDto[];
  items: ItemDto[];
  categories: CategoryDto[];
  folders: FolderDto[];
  tags: TagDto[];
  versions: VersionDto[];
  projects: ProjectDto[];
  envVars: unknown[];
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
