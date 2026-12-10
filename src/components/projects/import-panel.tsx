"use client";

// F5-04 — Import de .env: parseo local (C-12, sin ejecutar ni interpolar),
// vista previa con clasificación (nueva / igual / diferente / duplicada /
// vacía) y creación cifrada de las variables marcadas. El archivo nunca
// sale del navegador: solo viajan sobres v1 individuales.
import { useMemo, useState } from "react";
import { aadForItem } from "@/modules/crypto/aad";
import { encryptToEnvelope } from "@/modules/crypto/keys";
import { serializeEnvelope } from "@/modules/crypto/envelope";
import { parseEnvFile, type ParsedVar } from "@/modules/env/dotenv";
import { createEnvVar, reportVaultEvent } from "@/lib/client/api";
import { useVaultStore } from "@/stores/vault-store";
import { useI18n } from "@/i18n/provider";
import type { DecryptedEnvVar } from "@/stores/vault-types";

export type ImportState = "new" | "same" | "different" | "duplicate" | "empty";

interface ImportRow {
  parsed: ParsedVar;
  state: ImportState;
  defaultChecked: boolean;
}

interface ImportPanelProps {
  environmentId: string;
  onClose: () => void;
}

export function ImportPanel({ environmentId, onClose }: ImportPanelProps) {
  const { t } = useI18n();
  const dataKey = useVaultStore((s) => s.dataKey);
  const keyId = useVaultStore((s) => s.keyId);
  const meta = useVaultStore((s) => s.meta);
  const envVars = useVaultStore((s) => s.envVars);
  const refresh = useVaultStore((s) => s.refresh);

  const [text, setText] = useState("");
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const existing = useMemo(
    () => envVars.filter((v) => v.environmentId === environmentId && v.status === "ACTIVE"),
    [envVars, environmentId],
  );

  const parsed = useMemo(() => parseEnvFile(text), [text]);

  const rows = useMemo<ImportRow[]>(() => {
    const seenInFile = new Set<string>();
    return parsed.valid.map((entry) => {
      const duplicate = seenInFile.has(entry.name);
      seenInFile.add(entry.name);
      const current = existing.find((v) => v.name === entry.name);
      const state: ImportState = duplicate
        ? "duplicate"
        : current === undefined
          ? "new"
          : current.value === entry.value
            ? "same"
            : "different";
      return { parsed: entry, state, defaultChecked: state === "new" || state === "different" };
    });
  }, [parsed, existing]);

  const selected = useMemo(() => new Set([...checked].filter((id) => rows.some((row) => row.parsed.name === id))), [checked, rows]);
  const initialChecked = useMemo(() => new Set(rows.filter((row) => row.defaultChecked).map((row) => row.parsed.name)), [rows]);
  const effectiveChecked = checked.size === 0 && rows.length > 0 ? initialChecked : selected;

  async function envelopeFor(value: string, varId: string): Promise<string> {
    if (dataKey === null || keyId === null || meta === null) throw new Error("locked");
    const aad = aadForItem({ vaultId: meta.vaultId, recordId: `var:${varId}` });
    return serializeEnvelope(await encryptToEnvelope(dataKey, value, aad, keyId));
  }

  async function handleImport(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      let count = 0;
      for (const row of rows) {
        if (row.state === "duplicate" || row.state === "same") continue;
        if (!effectiveChecked.has(row.parsed.name)) continue;
        const id = crypto.randomUUID();
        await createEnvVar(environmentId, {
          id,
          nameEnc: await envelopeFor(row.parsed.name, id),
          valueEnc: await envelopeFor(row.parsed.value, id),
          varType: "STRING",
          classification: "SECRET",
          required: false,
        });
        count += 1;
      }
      reportVaultEvent("ENV_IMPORT", { count: String(count) });
      await refresh();
      setResult(t("envmgr.importDone", { count: String(count) }));
      setText("");
      setChecked(new Set());
    } catch {
      setError(t("errors.generic"));
    } finally {
      setBusy(false);
    }
  }

  const stateBadge: Record<ImportState, string> = {
    new: "text-[var(--vk-success)]",
    same: "vk-muted",
    different: "text-[var(--vk-warning)]",
    duplicate: "text-[var(--vk-warning)]",
    empty: "vk-muted",
  };

  return (
    <div className="flex flex-col gap-3">
      <p className="vk-muted text-xs">{t("envmgr.importNote")}</p>
      <textarea
        className="vk-input min-h-32 font-mono text-xs"
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={"DB_HOST=localhost\nDB_PASSWORD=\"secreto\""}
      />
      <div className="flex items-center gap-3">
        <label className="vk-muted text-xs underline cursor-pointer">
          {t("envmgr.importFromFile")}
          <input
            type="file"
            accept=".env,.txt,text/plain"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file === undefined) return;
              void file.text().then(setText);
              event.target.value = "";
            }}
          />
        </label>
        {parsed.invalid.length > 0 && (
          <span className="text-xs text-[var(--vk-danger)]">{t("envmgr.importInvalid", { count: String(parsed.invalid.length) })}</span>
        )}
        {parsed.duplicates.length > 0 && (
          <span className="text-xs text-[var(--vk-warning)]">{t("envmgr.importDuplicates", { names: parsed.duplicates.join(", ") })}</span>
        )}
      </div>

      {rows.length > 0 && (
        <ul className="flex flex-col divide-y divide-[var(--vk-border)] text-sm">
          {rows.map((row) => (
            <li key={row.parsed.name} className="flex items-center gap-2 py-2">
              <input
                type="checkbox"
                disabled={row.state === "duplicate" || row.state === "same"}
                checked={effectiveChecked.has(row.parsed.name)}
                onChange={(e) => {
                  const next = new Set(effectiveChecked);
                  if (e.target.checked) next.add(row.parsed.name);
                  else next.delete(row.parsed.name);
                  setChecked(next);
                }}
              />
              <span className="font-mono text-xs">{row.parsed.name}</span>
              <span className={`ml-auto text-xs ${stateBadge[row.state]}`}>{t(`envmgr.importState.${row.state}`)}</span>
            </li>
          ))}
        </ul>
      )}

      {result !== null && <p className="text-sm text-[var(--vk-success)]">{result}</p>}
      {error !== null && <p className="vk-danger text-sm">{error}</p>}
      <div className="flex gap-2">
        <button type="button" className="vk-btn-primary text-sm" disabled={busy || effectiveChecked.size === 0} onClick={() => void handleImport()}>
          {t("envmgr.importConfirm", { count: String(effectiveChecked.size) })}
        </button>
        <button type="button" className="vk-btn-ghost text-sm" onClick={onClose} disabled={busy}>
          {t("common.close")}
        </button>
      </div>
    </div>
  );
}

/** Utilidad para el preview del export (F5-05). */
export function countImportable(vars: DecryptedEnvVar[]): number {
  return vars.filter((v) => v.status === "ACTIVE").length;
}
