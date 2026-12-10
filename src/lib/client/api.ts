"use client";

// Utilidades cliente para hablar con /api/v1 (cookies same-origin por defecto).
import type { VaultBundle } from "@/types/vault";

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
  ) {
    super(code);
  }
}

async function request<T>(input: string, init?: RequestInit): Promise<T> {
  const response = await fetch(input, { ...init, credentials: "same-origin" });
  if (!response.ok) {
    let code = `HTTP_${response.status}`;
    try {
      const body = (await response.json()) as { error?: { code?: string } };
      code = body.error?.code ?? code;
    } catch {
      // cuerpo sin JSON: mantener código HTTP
    }
    throw new ApiError(response.status, code);
  }
  return (await response.json()) as T;
}

export function fetchVaultBundle(): Promise<VaultBundle> {
  return request<VaultBundle>("/api/v1/vault/bundle");
}

// ─── Mutaciones de Mi Bóveda (F2) — todas devuelven ack y el store re-hidrata ─

export interface ItemMutationBody {
  id?: string;
  itemType?: string;
  titleEnc: string;
  payloadEnc: string;
  favorite?: boolean;
  categoryId?: string | null;
  folderId?: string | null;
  tagIds?: string[];
  expiresAt?: string | null;
  lastPasswordChange?: string | null;
}

export function createItem(body: ItemMutationBody): Promise<{ id: string }> {
  return request<{ id: string }>("/api/v1/items", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function updateItem(id: string, body: Omit<ItemMutationBody, "id" | "itemType">): Promise<{ ok: true }> {
  return request<{ ok: true }>(`/api/v1/items/${id}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function deleteItem(id: string): Promise<{ ok: true }> {
  return request<{ ok: true }>(`/api/v1/items/${id}`, { method: "DELETE" });
}

export function restoreItem(id: string): Promise<{ ok: true }> {
  return request<{ ok: true }>(`/api/v1/items/${id}/restore`, { method: "POST" });
}

export function restoreVersion(itemId: string, versionId: string): Promise<{ ok: true }> {
  return request<{ ok: true }>(`/api/v1/items/${itemId}/restore-version`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ versionId }),
  });
}

export interface NamedCollectionBody {
  id: string;
  nameEnc: string;
  color?: string | null;
}

type CollectionKind = "categories" | "folders" | "tags" | "projects";

function collectionUrl(kind: CollectionKind, id?: string): string {
  return id === undefined ? `/api/v1/${kind}` : `/api/v1/${kind}/${id}`;
}

export function createCollection(
  kind: CollectionKind,
  body: NamedCollectionBody,
): Promise<{ id: string }> {
  return request<{ id: string }>(collectionUrl(kind), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function updateCollection(
  kind: CollectionKind,
  id: string,
  body: Omit<NamedCollectionBody, "id">,
): Promise<{ ok: true }> {
  return request<{ ok: true }>(collectionUrl(kind, id), {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function deleteCollection(kind: CollectionKind, id: string): Promise<{ ok: true }> {
  return request<{ ok: true }>(collectionUrl(kind, id), { method: "DELETE" });
}

export function restorePasswordAction(
  action: "rotate-password" | "rotate-recovery",
  wrapped: unknown,
): Promise<{ ok: true }> {
  return request<{ ok: true }>(`/api/v1/vault/${action}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ wrapped }),
  });
}

// ─── Auditoría ────────────────────────────────────────────────────────────────

type ClientReportableAction =
  | "VAULT_UNLOCK"
  | "VAULT_LOCK"
  | "SECRET_REVEALED"
  | "SECRET_COPIED"
  | "BREACH_CHECK"
  | "ENV_IMPORT"
  | "ENV_EXPORT";

export function reportVaultEvent(action: ClientReportableAction, meta?: Record<string, string>): void {
  void request("/api/v1/audit", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ action, meta }),
  }).catch(() => undefined); // fire & forget: nunca bloquea la UI ni filtra detalles
}

// ─── F5: entornos y variables ─────────────────────────────────────────────────

export interface ProjectUpdateBody {
  nameEnc?: string;
  descriptionEnc?: string | null;
  repoUrlEnc?: string | null;
  techStackEnc?: string | null;
  pathEnc?: string | null;
  notesEnc?: string | null;
}

export function updateProject(id: string, body: ProjectUpdateBody): Promise<{ ok: true }> {
  return request<{ ok: true }>(`/api/v1/projects/${id}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

export interface EnvironmentBody {
  id: string;
  envType: "LOCAL" | "DEVELOPMENT" | "TESTING" | "STAGING" | "PRODUCTION" | "CUSTOM";
  customNameEnc?: string;
}

export function createEnvironment(projectId: string, body: EnvironmentBody): Promise<{ id: string }> {
  return request<{ id: string }>(`/api/v1/projects/${projectId}/environments`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function renameEnvironment(id: string, customNameEnc: string): Promise<{ ok: true }> {
  return request<{ ok: true }>(`/api/v1/environments/${id}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ customNameEnc }),
  });
}

export function deleteEnvironment(id: string): Promise<{ ok: true }> {
  return request<{ ok: true }>(`/api/v1/environments/${id}`, { method: "DELETE" });
}

export interface EnvVarBody {
  id: string;
  nameEnc: string;
  valueEnc: string;
  descriptionEnc?: string;
  varType?: "STRING" | "NUMBER" | "BOOLEAN" | "JSON" | "MULTI_LINE" | "URL";
  classification?: "SECRET" | "PUBLIC_CONFIG" | "INTERNAL_CONFIG" | "OPTIONAL";
  required?: boolean;
}

export function createEnvVar(environmentId: string, body: EnvVarBody): Promise<{ id: string }> {
  return request<{ id: string }>(`/api/v1/environments/${environmentId}/variables`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

export interface EnvVarUpdateBody {
  nameEnc?: string;
  valueEnc?: string;
  descriptionEnc?: string | null;
  varType?: "STRING" | "NUMBER" | "BOOLEAN" | "JSON" | "MULTI_LINE" | "URL";
  classification?: "SECRET" | "PUBLIC_CONFIG" | "INTERNAL_CONFIG" | "OPTIONAL";
  required?: boolean;
  status?: "ACTIVE" | "ARCHIVED";
}

export function updateEnvVar(id: string, body: EnvVarUpdateBody): Promise<{ ok: true }> {
  return request<{ ok: true }>(`/api/v1/variables/${id}`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

export function deleteEnvVar(id: string): Promise<{ ok: true }> {
  return request<{ ok: true }>(`/api/v1/variables/${id}`, { method: "DELETE" });
}

export function restoreEnvVarVersion(id: string, versionId: string): Promise<{ ok: true }> {
  return request<{ ok: true }>(`/api/v1/variables/${id}/restore-version`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ versionId }),
  });
}

// ─── F3: analizador ───────────────────────────────────────────────────────────

/** Consulta el rango HIBP vía proxy del servidor (k-anonymity: solo 5 chars). */
export async function fetchPwnedRanges(prefix: string): Promise<string> {
  const response = await request<{ ranges: string }>("/api/v1/security/pwned", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ prefix }),
  });
  return response.ranges;
}

export async function downloadTextFile(filename: string, content: string): Promise<void> {
  const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}

/** F2-06 — Copiado al portapapeles con autolimpieza best-effort tras
 * `seconds` (SEC-11). La limpieza solo sobrescribe si el usuario no copió
 * otra cosa mientras tanto (limitación documentada del navegador). */
export async function copyWithAutoClear(text: string, seconds: number): Promise<void> {
  await navigator.clipboard.writeText(text);
  setTimeout(() => {
    void navigator.clipboard.writeText("").catch(() => undefined);
  }, seconds * 1000);
}
