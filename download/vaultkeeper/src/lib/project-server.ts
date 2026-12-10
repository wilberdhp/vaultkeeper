// F5-01 — Helpers de proyectos en el servidor: convierte sobres validados en
// columnas JSON. El servidor nunca descifra; solo serializa sobres íntegros.
import type { Envelope } from "@/modules/crypto/envelope";

export type ProjectExtraFields = Partial<{
  descriptionEnc: Envelope | null | undefined;
  repoUrlEnc: Envelope | null | undefined;
  techStackEnc: Envelope | null | undefined;
  pathEnc: Envelope | null | undefined;
  notesEnc: Envelope | null | undefined;
}>;

export function envelopeColumns(fields: ProjectExtraFields): {
  descriptionEnc?: string | null;
  repoUrlEnc?: string | null;
  techStackEnc?: string | null;
  pathEnc?: string | null;
  notesEnc?: string | null;
} {
  const out: ReturnType<typeof envelopeColumns> = {};
  for (const key of ["descriptionEnc", "repoUrlEnc", "techStackEnc", "pathEnc", "notesEnc"] as const) {
    const value = fields[key];
    if (value === undefined) continue; // sin cambios
    out[key] = value === null ? null : JSON.stringify(value);
  }
  return out;
}
