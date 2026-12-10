// F4-04 — Alertas de expiración y rotación + score de la bóveda. Todo se
// calcula EN EL CLIENTE desde el bundle descifrado (SEC-08): ninguna métrica,
// título ni valor sale del dispositivo. Las funciones son puras → testeables.
import type { VaultItemDecrypted } from "@/stores/vault-types";
import { secretValueFields } from "@/modules/vault/item-payloads";
import { STALE_PASSWORD_DAYS } from "@/modules/vault/aging";

const DAY_MS = 24 * 60 * 60 * 1000;
/** Ventana de aviso previo a la expiración (criterio F4-04). */
export const EXPIRY_WARN_DAYS = 30;
/** Edad máxima del valor secreto antes de pedir rotación (criterio F4-04). */
export const ROTATION_MAX_DAYS = 90;

export type ExpiryState = "none" | "ok" | "soon" | "expired";
export type RotationState = "none" | "ok" | "overdue";

/** Estado de expiración de un item (expiresAt es metadata del item, F0). */
export function expiryState(expiresAt: Date | null, now: number, warnDays = EXPIRY_WARN_DAYS): ExpiryState {
  if (expiresAt === null) return "none";
  const diff = expiresAt.getTime() - now;
  if (diff < 0) return "expired";
  if (diff <= warnDays * DAY_MS) return "soon";
  return "ok";
}

/** Estado de rotación del valor secreto (lastPasswordChange, F2-03). */
export function rotationState(
  lastPasswordChange: Date | null,
  now: number,
  maxDays = ROTATION_MAX_DAYS,
): RotationState {
  if (lastPasswordChange === null) return "none";
  if (now - lastPasswordChange.getTime() > maxDays * DAY_MS) return "overdue";
  return "ok";
}

export interface SecretAlert {
  itemId: string;
  title: string;
  itemType: VaultItemDecrypted["itemType"];
  /** Fecha relevante en ISO (expira / última rotación). */
  detail: string;
}

export interface VaultAlerts {
  expired: SecretAlert[];
  expiringSoon: SecretAlert[];
  rotationOverdue: SecretAlert[];
}

/** Recolecta todas las alertas de una bóveda (items activos). */
export function collectAlerts(items: VaultItemDecrypted[], now: number): VaultAlerts {
  const expired: SecretAlert[] = [];
  const expiringSoon: SecretAlert[] = [];
  const rotationOverdue: SecretAlert[] = [];
  for (const item of items) {
    if (item.deleted) continue;
    const expiry = expiryState(item.expiresAt, now);
    if (expiry === "expired") {
      expired.push(toAlert(item, item.expiresAt));
    } else if (expiry === "soon") {
      expiringSoon.push(toAlert(item, item.expiresAt));
    }
    if (rotationState(item.lastPasswordChange, now) === "overdue") {
      rotationOverdue.push(toAlert(item, item.lastPasswordChange));
    }
  }
  const byDate = (a: SecretAlert, b: SecretAlert) => a.detail.localeCompare(b.detail);
  expired.sort(byDate);
  expiringSoon.sort(byDate);
  rotationOverdue.sort(byDate);
  return { expired, expiringSoon, rotationOverdue };
}

function toAlert(item: VaultItemDecrypted, date: Date | null): SecretAlert {
  return {
    itemId: item.id,
    title: item.title,
    itemType: item.itemType,
    detail: date !== null ? date.toISOString().slice(0, 10) : "",
  };
}

export interface ReusedGroup {
  itemIds: string[];
  titles: string[];
}

/** Grupos de items que comparten el MISMO valor secreto (comparación en
 * memoria; el valor nunca se incluye en el resultado). */
export function reusedPasswordGroups(items: VaultItemDecrypted[]): ReusedGroup[] {
  const byValue = new Map<string, { id: string; title: string }[]>();
  for (const item of items) {
    if (item.deleted) continue;
    const field = secretValueFields[item.itemType];
    if (field === null) continue;
    const value = item.payload[field];
    if (typeof value !== "string" || value === "") continue;
    const bucket = byValue.get(value) ?? [];
    bucket.push({ id: item.id, title: item.title });
    byValue.set(value, bucket);
  }
  return [...byValue.values()]
    .filter((bucket) => bucket.length > 1)
    .map((bucket) => ({ itemIds: bucket.map((b) => b.id), titles: bucket.map((b) => b.title) }));
}

/** Ids de items con valor secreto cuya fecha efectiva supera el umbral. */
export function staleSecretIds(items: VaultItemDecrypted[], now: number, maxDays = STALE_PASSWORD_DAYS): Set<string> {
  const ids = new Set<string>();
  for (const item of items) {
    if (item.deleted) continue;
    if (secretValueFields[item.itemType] === null) continue;
    const effective = (item.lastPasswordChange ?? item.createdAt).getTime();
    if (now - effective > maxDays * DAY_MS) ids.add(item.id);
  }
  return ids;
}

export interface VaultScoreFactors {
  weak: Set<string>;
  reused: Set<string>;
  stale: Set<string>;
  expired: Set<string>;
  overdue: Set<string>;
}

export interface VaultScore {
  /** 0–100: 100 sin factores de riesgo; cada item afectado resta 5 (mín. 0). */
  score: number;
  affectedIds: Set<string>;
  counts: { weak: number; reused: number; stale: number; expired: number; overdue: number };
}

/** Score combinado a partir de los factores ya calculados (weak requiere
 * zxcvbn local, el resto sale de collectAlerts/stale/reused). */
export function vaultScore(factors: VaultScoreFactors): VaultScore {
  const affected = new Set<string>();
  for (const set of [factors.weak, factors.reused, factors.stale, factors.expired, factors.overdue]) {
    for (const id of set) affected.add(id);
  }
  const score = Math.max(0, 100 - 5 * affected.size);
  return {
    score,
    affectedIds: affected,
    counts: {
      weak: factors.weak.size,
      reused: factors.reused.size,
      stale: factors.stale.size,
      expired: factors.expired.size,
      overdue: factors.overdue.size,
    },
  };
}
