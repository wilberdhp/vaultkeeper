// F6-04 — CSV propio para export/import de items. Formato documentado:
// cabecera `type,title,username,url,password,notes,favorite`; RFC 4180 para
// comillas/comas/saltos de línea. El CSV viaja EN CLARO: la export exige
// confirmación en la UI y la import solo crea CREDENTIAL y SECURE_NOTE
// («note» en el CSV; los demás tipos van por el JSON cifrado).
import type { BackupPayload } from "./format";

export const CSV_HEADER = "type,title,username,url,password,notes,favorite" as const;

interface CsvRow {
  type: "credential" | "note";
  title: string;
  username: string;
  url: string;
  password: string;
  notes: string;
  favorite: boolean;
}

function csvField(value: string): string {
  if (/[",\r\n]/.test(value)) return `"${value.replace(/"/g, '""')}"`;
  return value;
}

export function exportCsv(rows: CsvRow[]): string {
  return (
    [
      CSV_HEADER,
      ...rows.map((row) =>
        [row.type, row.title, row.username, row.url, row.password, row.notes, row.favorite ? "1" : "0"].map(csvField).join(","),
      ),
    ].join("\r\n") + "\r\n"
  );
}

/** Parser RFC 4180 mínimo (comillas dobles escapadas, CRLF/LF). */
export function parseCsv(text: string): { rows: CsvRow[]; invalid: number[] } {
  const records: string[][] = [];
  let field = "";
  let record: string[] = [];
  let inQuotes = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i]!;
    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += char;
      }
      continue;
    }
    if (char === '"') {
      inQuotes = true;
      continue;
    }
    if (char === ",") {
      record.push(field);
      field = "";
      continue;
    }
    if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i += 1;
      record.push(field);
      field = "";
      if (record.some((entry) => entry !== "") || record.length > 1) records.push(record);
      record = [];
      continue;
    }
    field += char;
  }
  record.push(field);
  if (record.some((entry) => entry !== "") || record.length > 1) records.push(record);

  const invalid: number[] = [];
  const rows: CsvRow[] = [];
  records.forEach((cells, index) => {
    if (index === 0 && cells[0] === "type") return; // cabecera
    const [type, title, username, url, password, notes, favorite] = cells;
    if (type === undefined || (type !== "credential" && type !== "note") || (title ?? "").trim() === "") {
      invalid.push(index + 1);
      return;
    }
    rows.push({
      type,
      title: title!.trim(),
      username: username ?? "",
      url: url ?? "",
      password: password ?? "",
      notes: notes ?? "",
      favorite: favorite === "1",
    });
  });
  return { rows, invalid };
}

/** Payload del backup → filas CSV (solo CREDENTIAL/SECURE_NOTE). */
export function payloadToCsvRows(payload: BackupPayload): CsvRow[] {
  return payload.items
    .filter((entry) => entry.itemType === "CREDENTIAL" || entry.itemType === "SECURE_NOTE")
    .map((entry) => {
      let username = "";
      let url = "";
      let password = "";
      let notes = "";
      try {
        const parsed: unknown = JSON.parse(entry.payload);
        if (typeof parsed === "object" && parsed !== null) {
          const record = parsed as Record<string, unknown>;
          username = typeof record.username === "string" ? record.username : "";
          url = typeof record.url === "string" ? record.url : "";
          password = typeof record.password === "string" ? record.password : "";
          notes = typeof record.notes === "string" ? record.notes : typeof record.text === "string" ? record.text : "";
        }
      } catch {
        // payload corrupto: se exporta vacío (el checksum del archivo lo detecta)
      }
      return {
        type: entry.itemType === "CREDENTIAL" ? ("credential" as const) : ("note" as const),
        title: entry.title,
        username,
        url,
        password,
        notes,
        favorite: entry.favorite,
      };
    });
}

/** Fila CSV → item a crear en la importación (payload JSON del tipo). */
export function csvRowToItem(row: CsvRow): { itemType: "CREDENTIAL" | "SECURE_NOTE"; title: string; payload: string; favorite: boolean } {
  if (row.type === "note") {
    return { itemType: "SECURE_NOTE", title: row.title, payload: JSON.stringify({ text: row.notes }), favorite: row.favorite };
  }
  return {
    itemType: "CREDENTIAL",
    title: row.title,
    payload: JSON.stringify({ username: row.username, password: row.password, url: row.url, notes: row.notes }),
    favorite: row.favorite,
  };
}
