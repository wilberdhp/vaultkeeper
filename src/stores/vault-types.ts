// Tipos descifrados en memoria (solo viven en el store del cliente mientras la
// bóveda está desbloqueada — jamás se persisten).
import type { ItemPayload, ItemType } from "@/modules/vault/item-payloads";

export interface VaultItemDecrypted {
  id: string;
  itemType: ItemType;
  title: string;
  payload: ItemPayload;
  favorite: boolean;
  categoryId: string | null;
  folderId: string | null;
  /** F4-05: proyecto asociado (FK). */
  projectId: string | null;
  tagIds: string[];
  lastPasswordChange: Date | null;
  expiresAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
  deleted: boolean;
  deletedAt: Date | null;
}

export interface DecryptedCategory {
  id: string;
  /** systemKey para categorías de sistema (el nombre se resuelve vía i18n en render). */
  systemKey: string | null;
  /** Nombre descifrado de categorías personalizadas (null en las de sistema). */
  name: string | null;
  sortOrder: number;
}

export interface DecryptedFolder {
  id: string;
  name: string;
  createdAt: Date;
}

export interface DecryptedTag {
  id: string;
  name: string;
  color: string | null;
}

/** F4-05 — Proyecto (nombre descifrado). CRUD completo en F5-01. */
export interface DecryptedProject {
  id: string;
  name: string;
  createdAt: Date;
}

/** Versión SIN descifrar: los sobres se abren bajo demanda en la vista de
 * historial (podrían ser muchas). */
export interface EncryptedVersionDto {
  id: string;
  vaultItemId: string;
  versionNo: number;
  changeReason: "CREATE" | "EDIT" | "DELETE" | "ROTATE" | "RESTORE";
  titleEnc: string | null;
  payloadEnc: string;
  keyId: string;
  createdAt: Date;
}

/** Versión descifrada (vista historial). */
export interface DecryptedVersion {
  id: string;
  versionNo: number;
  changeReason: string;
  title: string;
  payload: ItemPayload;
  createdAt: Date;
}
