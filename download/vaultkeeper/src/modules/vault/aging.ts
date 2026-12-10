// F2-02 — Métricas del dashboard, calculadas TODO en el cliente a partir del
// bundle descifrado (el servidor no tiene datos para ello).
import type { VaultItemDecrypted, DecryptedCategory } from "@/stores/vault-types";
import { passwordFields, type ItemType } from "./item-payloads";

export const STALE_PASSWORD_DAYS = 90;
export const EXPIRY_SOON_DAYS = 30;

const DAY_MS = 24 * 60 * 60 * 1000;

export interface DashboardIndicators {
  totalItems: number;
  credentials: number;
  keysAndTokens: number;
  notes: number;
  techCredentials: number;
  sshKeys: number;
  envVariables: number; // Fase 5 — honesto: 0 hasta entonces
  projects: number; // Fase 5
  stalePasswords: number;
  favorites: number;
}

function effectivePasswordDate(item: VaultItemDecrypted): number {
  return (item.lastPasswordChange ?? item.createdAt).getTime();
}

export function dashboardIndicators(items: VaultItemDecrypted[], projectCount = 0): DashboardIndicators {
  const now = Date.now();
  const byType = (t: ItemType) => items.filter((i) => i.itemType === t && !i.deleted).length;
  const stale = items.filter((item) => {
    if (item.deleted) return false;
    const field = passwordFields[item.itemType];
    if (field === null) return false;
    const value = item.payload[field];
    if (typeof value !== "string" || value === "") return false;
    return now - effectivePasswordDate(item) > STALE_PASSWORD_DAYS * DAY_MS;
  });
  return {
    totalItems: items.filter((i) => !i.deleted).length,
    credentials: byType("CREDENTIAL"),
    keysAndTokens: byType("API_KEY") + byType("TOKEN"),
    notes: byType("SECURE_NOTE"),
    techCredentials: byType("TECH_CREDENTIAL"),
    sshKeys: byType("SSH_KEY"),
    envVariables: 0,
    projects: projectCount,
    stalePasswords: stale.length,
    favorites: items.filter((i) => i.favorite && !i.deleted).length,
  };
}

/** Distribución de edad de contraseñas para el gráfico de salud. */
export function passwordAgeBuckets(
  items: VaultItemDecrypted[],
): { label: string; count: number }[] {
  const now = Date.now();
  const buckets = [
    { label: "<30d", count: 0 },
    { label: "30–90d", count: 0 },
    { label: "90–180d", count: 0 },
    { label: ">180d", count: 0 },
  ];
  for (const item of items) {
    if (item.deleted) continue;
    const field = passwordFields[item.itemType];
    if (field === null) continue;
    const value = item.payload[field];
    if (typeof value !== "string" || value === "") continue;
    const ageDays = (now - effectivePasswordDate(item)) / DAY_MS;
    if (ageDays < 30) buckets[0]!.count += 1;
    else if (ageDays < 90) buckets[1]!.count += 1;
    else if (ageDays < 180) buckets[2]!.count += 1;
    else buckets[3]!.count += 1;
  }
  return buckets;
}

/** Actividad (creaciones y actualizaciones) por mes, últimos `months` meses. */
export function activityByMonth(
  items: VaultItemDecrypted[],
  months = 6,
): { month: string; created: number; updated: number }[] {
  const result: { month: string; created: number; updated: number }[] = [];
  const now = new Date();
  for (let offset = months - 1; offset >= 0; offset--) {
    const start = new Date(now.getFullYear(), now.getMonth() - offset, 1);
    const end = new Date(now.getFullYear(), now.getMonth() - offset + 1, 1);
    const label = `${start.getFullYear()}-${String(start.getMonth() + 1).padStart(2, "0")}`;
    let created = 0;
    let updated = 0;
    for (const item of items) {
      if (item.createdAt >= start && item.createdAt < end) created += 1;
      if (item.updatedAt >= start && item.updatedAt < end && item.createdAt < start) updated += 1;
    }
    result.push({ month: label, created, updated });
  }
  return result;
}

/** Top categorías por número de items (el nombre lo resuelve el componente vía i18n). */
export function topCategories(
  items: VaultItemDecrypted[],
  categories: DecryptedCategory[],
  resolveName: (category: DecryptedCategory) => string,
  limit = 5,
): { name: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const item of items) {
    if (item.deleted || item.categoryId === null) continue;
    counts.set(item.categoryId, (counts.get(item.categoryId) ?? 0) + 1);
  }
  return categories
    .map((c) => ({ id: c.id, name: resolveName(c), count: counts.get(c.id) ?? 0 }))
    .sort((a, b) => b.count - a.count)
    .slice(0, limit)
    .map(({ name, count }) => ({ name, count }));
}

/** Items cuya fecha de expiración cae dentro de `days` días (o ya vencidos). */
export function expirySoon(items: VaultItemDecrypted[], days = EXPIRY_SOON_DAYS): VaultItemDecrypted[] {
  const now = Date.now();
  return items
    .filter((i) => !i.deleted && i.expiresAt !== null && i.expiresAt.getTime() - now < days * DAY_MS)
    .sort((a, b) => (a.expiresAt?.getTime() ?? 0) - (b.expiresAt?.getTime() ?? 0));
}
