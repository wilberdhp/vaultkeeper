// F5-06 — Comparación de entornos. Función pura: nombres y estados, JAMÁS
// valores (el criterio exige «sin valores en claro por defecto»; el revelado
// explícito lo gestiona la UI por fila).
import type { DecryptedEnvVar } from "@/stores/vault-types";

export type DiffStatus = "same" | "different" | "onlyA" | "onlyB";

export interface DiffRow {
  name: string;
  status: DiffStatus;
  emptyA: boolean;
  emptyB: boolean;
  /** La variable es obligatoria en A pero no existe en B (y viceversa). */
  requiredMissingInB: boolean;
  requiredMissingInA: boolean;
}

function activeByName(vars: DecryptedEnvVar[]): Map<string, DecryptedEnvVar> {
  const map = new Map<string, DecryptedEnvVar>();
  for (const variable of vars) {
    if (variable.status !== "ACTIVE") continue;
    if (!map.has(variable.name)) map.set(variable.name, variable);
  }
  return map;
}

export function compareEnvironments(a: DecryptedEnvVar[], b: DecryptedEnvVar[]): DiffRow[] {
  const mapA = activeByName(a);
  const mapB = activeByName(b);
  const names = [...new Set([...mapA.keys(), ...mapB.keys()])].sort((x, y) => x.localeCompare(y));
  return names.map((name) => {
    const inA = mapA.get(name);
    const inB = mapB.get(name);
    const emptyA = inA !== undefined && inA.value === "";
    const emptyB = inB !== undefined && inB.value === "";
    return {
      name,
      status:
        inA === undefined ? ("onlyB" as const) : inB === undefined ? ("onlyA" as const) : inA.value === inB.value ? ("same" as const) : ("different" as const),
      emptyA,
      emptyB,
      requiredMissingInB: inA?.required === true && inB === undefined,
      requiredMissingInA: inB?.required === true && inA === undefined,
    };
  });
}
