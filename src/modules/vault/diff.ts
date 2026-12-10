// F2-07 — Diff simplificado entre versiones (en el cliente: el servidor no
// puede comparar ciphertext). Compara títulos y campos del payload.
export interface FieldChange {
  field: string;
  from: string;
  to: string;
}

function stringify(value: unknown): string {
  if (value === null || value === undefined) return "";
  return typeof value === "string" ? value : String(value);
}

/** Diferencias campo a campo entre dos payloads. */
export function diffPayloads(
  a: Record<string, unknown>,
  b: Record<string, unknown>,
): FieldChange[] {
  const changes: FieldChange[] = [];
  const keys = new Set([...Object.keys(a), ...Object.keys(b)].sort());
  for (const key of keys) {
    const from = stringify(a[key]);
    const to = stringify(b[key]);
    if (from !== to) {
      changes.push({ field: key, from, to });
    }
  }
  return changes;
}

/** Diff de títulos: '' ↔ título si cambió. */
export function diffTitles(a: string, b: string): FieldChange | null {
  return a !== b ? { field: "title", from: a, to: b } : null;
}
