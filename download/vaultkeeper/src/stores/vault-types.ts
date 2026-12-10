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
  /** Item padre (null para versiones de variables de entorno, F5-07). */
  vaultItemId: string | null;
  parentType: "VAULT_ITEM" | "ENV_VARIABLE";
  envVarId: string | null;
  versionNo: number;
  changeReason: "CREATE" | "EDIT" | "DELETE" | "ROTATE" | "RESTORE";
  titleEnc: string | null;
  payloadEnc: string;
  keyId: string;
  createdAt: Date;
}

/** Versión descifrada (vista historial de items). */
export interface DecryptedVersion {
  id: string;
  versionNo: number;
  changeReason: string;
  title: string;
  payload: ItemPayload;
  createdAt: Date;
}

/** Versión de variable descifrada (historial F5-07). El sobre del snapshot
 * es un JSON {nameEnc, valueEnc, descriptionEnc, varType, classification,
 * required} cuyos sobres comparten el AAD de la variable (`var:<id>`). */
export interface DecryptedVarVersion {
  id: string;
  envVarId: string | null;
  versionNo: number;
  changeReason: string;
  name: string;
  value: string;
  description: string | null;
  varType: string;
  classification: string;
  required: boolean;
  createdAt: Date;
}

/** F5-01 — Proyecto descifrado (campos §10.1). */
export interface DecryptedProject {
  id: string;
  name: string;
  description: string | null;
  repoUrl: string | null;
  techStack: string | null;
  path: string | null;
  notes: string | null;
  createdAt: Date;
}

/** F5-02 — Entorno descifrado (CUSTOM porta su nombre propio). */
export interface DecryptedEnvironment {
  id: string;
  projectId: string;
  envType: "LOCAL" | "DEVELOPMENT" | "TESTING" | "STAGING" | "PRODUCTION" | "CUSTOM";
  customName: string | null;
  createdAt: Date;
}

/** F5-03 — Variable de entorno descifrada (solo memoria, SEC-08). */
export interface DecryptedEnvVar {
  id: string;
  environmentId: string;
  name: string;
  value: string;
  description: string | null;
  varType: "STRING" | "NUMBER" | "BOOLEAN" | "JSON" | "MULTI_LINE" | "URL";
  classification: "SECRET" | "PUBLIC_CONFIG" | "INTERNAL_CONFIG" | "OPTIONAL";
  required: boolean;
  status: "ACTIVE" | "ARCHIVED";
  rotatedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}
