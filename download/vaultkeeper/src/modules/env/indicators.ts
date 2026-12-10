// F5-08 — Indicadores de seguridad del .env (§10.8). Todas las reglas son
// puras y calculadas en cliente (ADR-06). IMPORTANTE: la antigüedad se informa
// como «antigua / sin cambios» — jamás se afirma compromiso por antigüedad.
import type { DecryptedEnvironment, DecryptedEnvVar } from "@/stores/vault-types";

const DAY_MS = 24 * 60 * 60 * 1000;
export const ENV_STALE_DAYS = 90;

/** Nombres que sugieren secreto aunque la clasificación no sea SECRET. */
const SECRETISH = /secret|token|key|password|passwd|credential|api_?key|private|auth|cert|signature/i;

export interface EnvFinding {
  environmentId: string;
  name: string;
}

export interface EnvIndicators {
  /** Antiguas: ≥90 días sin cambios (rotatedAt o createdAt). Solo hecho, sin juicio. */
  stale: EnvFinding[];
  /** Sin descripción (activas). */
  noDescription: EnvFinding[];
  /** Mismo nombre repetido dentro del mismo entorno. */
  duplicated: EnvFinding[];
  /** Clasificación no-SECRET con nombre que sugiere secreto (posible mala clasificación). */
  exposed: EnvFinding[];
  /** Obligatoria en un entorno ausente en otro del mismo proyecto. */
  missing: { name: string; presentIn: string; missingIn: string }[];
  /** Recordatorio de rotación: rotatedAt ≥90 días. Sin afirmar compromiso. */
  rotation: (EnvFinding & { rotatedAt: Date })[];
}

export function computeEnvIndicators(environments: DecryptedEnvironment[], vars: DecryptedEnvVar[], now: number): EnvIndicators {
  const stale: EnvFinding[] = [];
  const noDescription: EnvFinding[] = [];
  const duplicated: EnvFinding[] = [];
  const exposed: EnvFinding[] = [];
  const rotation: EnvIndicators["rotation"] = [];

  const byEnv = new Map<string, Map<string, number>>();
  for (const variable of vars) {
    if (variable.status !== "ACTIVE") continue;
    const envId = variable.environmentId;
    const effective = (variable.rotatedAt ?? variable.createdAt).getTime();
    if (now - effective > ENV_STALE_DAYS * DAY_MS) {
      stale.push({ environmentId: envId, name: variable.name });
    }
    if (variable.rotatedAt !== null && now - variable.rotatedAt.getTime() > ENV_STALE_DAYS * DAY_MS) {
      rotation.push({ environmentId: envId, name: variable.name, rotatedAt: variable.rotatedAt });
    }
    if (variable.description === null || variable.description.trim() === "") {
      noDescription.push({ environmentId: envId, name: variable.name });
    }
    if (variable.classification !== "SECRET" && SECRETISH.test(variable.name)) {
      exposed.push({ environmentId: envId, name: variable.name });
    }
    const counts = byEnv.get(envId) ?? new Map<string, number>();
    counts.set(variable.name, (counts.get(variable.name) ?? 0) + 1);
    byEnv.set(envId, counts);
  }

  for (const [envId, counts] of byEnv) {
    for (const [name, count] of counts) {
      if (count > 1) duplicated.push({ environmentId: envId, name });
    }
  }

  // Obligatorias ausentes: por cada entorno del proyecto, toda obligatoria de
  // otro entorno que no exista aquí (solo mismo proyecto — caller filtra).
  const envIds = environments.map((e) => e.id);
  const missing: EnvIndicators["missing"] = [];
  for (const sourceId of envIds) {
    const source = byEnv.get(sourceId);
    for (const targetId of envIds) {
      if (targetId === sourceId) continue;
      const target = byEnv.get(targetId);
      if (source === undefined || target === undefined) continue;
      for (const variable of vars) {
        if (variable.environmentId !== sourceId || variable.status !== "ACTIVE" || !variable.required) continue;
        if (!target.has(variable.name)) {
          missing.push({ name: variable.name, presentIn: sourceId, missingIn: targetId });
        }
      }
    }
  }
  // Deduplicar pares A→B repetidos.
  const seenMissing = new Set<string>();
  const uniqueMissing = missing.filter((entry) => {
    const key = `${entry.presentIn}>${entry.missingIn}:${entry.name}`;
    if (seenMissing.has(key)) return false;
    seenMissing.add(key);
    return true;
  });

  return { stale, noDescription, duplicated, exposed, missing: uniqueMissing, rotation };
}
