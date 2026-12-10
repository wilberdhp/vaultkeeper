// F5-04/F5-05 — Codec dotenv (gate C-12). Parseo y serialización 100 % local:
// NUNCA se ejecuta contenido, no hay interpolación de variables ni expansión
// de comandos, y el texto crudo jamás sale del navegador (ADR-08). El
// round-trip serialize→parse debe reproducir los valores íntegros (criterio
// F5-03: multilínea y caracteres especiales).
import type { DecryptedEnvVar } from "@/stores/vault-types";

export interface ParsedVar {
  name: string;
  value: string;
  /** Línea (1-based) donde empieza la asignación, para vista previa. */
  line: number;
}

export type InvalidReason = "noSeparator" | "badName" | "unclosedQuote";

export interface ParseResult {
  valid: ParsedVar[];
  invalid: { line: number; reason: InvalidReason }[];
  /** Nombres repetidos dentro del mismo archivo (la última gana en dotenv real). */
  duplicates: string[];
  /** Nombres con valor vacío. */
  empty: string[];
}

const NAME_RE = /^[A-Za-z_][A-Za-z0-9_]*$/;

export function parseEnvFile(text: string): ParseResult {
  const valid: ParsedVar[] = [];
  const invalid: ParseResult["invalid"] = [];
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  const empty: string[] = [];

  const lines = text.split(/\r?\n/);
  let i = 0;
  while (i < lines.length) {
    const rawLine = lines[i]!;
    const lineNo = i + 1;
    const line = rawLine.trim();
    i += 1;
    if (line === "" || line.startsWith("#")) continue;
    const withoutExport = line.startsWith("export ") ? line.slice(7).trimStart() : line;
    const eq = withoutExport.indexOf("=");
    if (eq === -1) {
      invalid.push({ line: lineNo, reason: "noSeparator" });
      continue;
    }
    const name = withoutExport.slice(0, eq).trim();
    if (!NAME_RE.test(name)) {
      invalid.push({ line: lineNo, reason: "badName" });
      continue;
    }
    const rest = withoutExport.slice(eq + 1);
    // «export» puede haber quedado tras el trim en la MISMA línea; el nombre ya lo excluye.

    // Valores con comillas: soportan multilínea y escapes (C-12).
    let value: string;
    if (rest.startsWith('"')) {
      const builder: string[] = [];
      let cursor = rest.slice(1);
      let closed = false;
      while (true) {
        const end = findDoubleQuoteEnd(cursor);
        if (end !== -1) {
          builder.push(cursor.slice(0, end));
          closed = true;
          break;
        }
        if (i >= lines.length) break;
        builder.push(cursor);
        builder.push("\n");
        cursor = lines[i]!;
        i += 1;
      }
      if (!closed) {
        invalid.push({ line: lineNo, reason: "unclosedQuote" });
        continue;
      }
      value = unescapeDouble(builder.join(""));
    } else if (rest.startsWith("'")) {
      const end = rest.indexOf("'", 1);
      if (end === -1) {
        invalid.push({ line: lineNo, reason: "unclosedQuote" });
        continue;
      }
      value = rest.slice(1, end);
    } else {
      value = stripInlineComment(rest).trim();
    }

    if (seen.has(name)) duplicates.add(name);
    seen.add(name);
    if (value === "") empty.push(name);
    valid.push({ name, value, line: lineNo });
  }
  return { valid, invalid, duplicates: [...duplicates], empty };
}

/** Índice de la comilla doble de cierre que NO esté escapada. */
function findDoubleQuoteEnd(chunk: string): number {
  let index = 0;
  while (index < chunk.length) {
    if (chunk[index] === "\\") {
      index += 2;
      continue;
    }
    if (chunk[index] === '"') return index;
    index += 1;
  }
  return -1;
}

function unescapeDouble(value: string): string {
  return value.replace(/\\(.)/g, (_, char: string) => {
    if (char === "n") return "\n";
    if (char === "t") return "\t";
    if (char === "r") return "\r";
    return char; // \" → " y \\ → \
  });
}

function stripInlineComment(value: string): string {
  // Un # solo comenta si va precedido de espacio en blanco (convención dotenv).
  const match = /(^|\s)#/.exec(value);
  return match?.index === undefined ? value : value.slice(0, match.index);
}

export interface SerializableVar {
  name: string;
  value: string;
}

/** Serializa para export (F5-05). `template=true` genera plantilla: solo
 * nombres con valor vacío, sin ningún contenido. */
export function serializeEnvFile(vars: SerializableVar[], template = false): string {
  return (
    vars
      .map((variable) => {
        if (template) return `${variable.name}=`;
        return `${variable.name}=${quoteValue(variable.value)}`;
      })
      .join("\n") + (vars.length > 0 ? "\n" : "")
  );
}

/** Entrecomilla SOLO cuando es imprescindible para el round-trip. */
function quoteValue(value: string): string {
  const needsQuotes = value === "" || /[\s"'#\\]/.test(value);
  if (!needsQuotes) return value;
  const escaped = value
    .replace(/\\/g, "\\\\")
    .replace(/"/g, '\\"')
    .replace(/\n/g, "\\n")
    .replace(/\r/g, "\\r")
    .replace(/\t/g, "\\t");
  return `"${escaped}"`;
}

/** Selección de variables activas con nombre y valor (F5-05). */
export function toSerializable(vars: DecryptedEnvVar[], onlyIds?: Set<string>): SerializableVar[] {
  return vars
    .filter((variable) => variable.status === "ACTIVE" && (onlyIds === undefined || onlyIds.has(variable.id)))
    .map((variable) => ({ name: variable.name, value: variable.value }));
}
