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

/** F4-05/F5-01 — Proyecto (campos §10.1, todos cifrados salvo timestamps). */
export interface ProjectDto {
  id: string;
  nameEnc: string;
  descriptionEnc: string | null;
  repoUrlEnc: string | null;
  techStackEnc: string | null;
  pathEnc: string | null;
  notesEnc: string | null;
  createdAt: string;
}

/** F5-02 — Entorno de un proyecto (5 tipos + CUSTOM con nombre propio). */
export interface EnvironmentDto {
  id: string;
  projectId: string;
  envType: "LOCAL" | "DEVELOPMENT" | "TESTING" | "STAGING" | "PRODUCTION" | "CUSTOM";
  customNameEnc: string | null;
  createdAt: string;
}

/** F5-03 — Variable cifrada de un entorno (nombre y valor SIEMPRE cifrados). */
export interface EnvVarDto {
  id: string;
  environmentId: string;
  nameEnc: string;
  valueEnc: string;
  descriptionEnc: string | null;
  varType: "STRING" | "NUMBER" | "BOOLEAN" | "JSON" | "MULTI_LINE" | "URL";
  classification: "SECRET" | "PUBLIC_CONFIG" | "INTERNAL_CONFIG" | "OPTIONAL";
  required: boolean;
  status: "ACTIVE" | "ARCHIVED";
  rotatedAt: string | null;
  keyId: string;
  createdAt: string;
  updatedAt: string;
}

export type VersionParent = "VAULT_ITEM" | "ENV_VARIABLE";

export interface VersionDto {
  id: string;
  vaultItemId: string | null;
  /** F5-07: versiones de variables de entorno (parentType + envVarId). */
  parentType: VersionParent;
  envVarId: string | null;
  versionNo: number;
  changeReason: "CREATE" | "EDIT" | "DELETE" | "ROTATE" | "RESTORE";
  /** Snapshot del título (sobre v1) — nullable por compatibilidad. */
  titleEnc: string | null;
  /** Items: sobre v1 del payload. Variables: JSON {nameEnc, valueEnc, descriptionEnc, varType, classification, required}. */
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
  environments: EnvironmentDto[];
  envVars: EnvVarDto[];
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
