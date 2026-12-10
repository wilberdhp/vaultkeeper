"use client";

// F5-03 — Tabla de variables: buscar, filtrar, ordenar, mostrar/ocultar,
// copiar (auditado + autolimpieza del portapapeles), seleccionar para export
// y acciones (editar/historial/borrar).
import { useMemo, useState } from "react";
import { Eye, EyeOff, Copy, Pencil, History, Trash2 } from "lucide-react";
import { copyWithAutoClear, deleteEnvVar, reportVaultEvent } from "@/lib/client/api";
import { useVaultStore } from "@/stores/vault-store";
import { useI18n } from "@/i18n/provider";
import type { DecryptedEnvVar } from "@/stores/vault-types";

type ClassificationFilter = "all" | "SECRET" | "PUBLIC_CONFIG" | "INTERNAL_CONFIG" | "OPTIONAL";

interface VariableTableProps {
  variables: DecryptedEnvVar[];
  onEdit: (variable: DecryptedEnvVar) => void;
  onHistory: (variable: DecryptedEnvVar) => void;
  onDeleted: () => void;
  selectedIds: Set<string>;
  onToggleSelect: (id: string) => void;
}

export function VariableTable({ variables, onEdit, onHistory, onDeleted, selectedIds, onToggleSelect }: VariableTableProps) {
  const { t } = useI18n();
  const meta = useVaultStore((s) => s.meta);
  const refresh = useVaultStore((s) => s.refresh);

  const [query, setQuery] = useState("");
  const [classification, setClassification] = useState<ClassificationFilter>("all");
  const [onlyRequired, setOnlyRequired] = useState(false);
  const [onlyDuplicates, setOnlyDuplicates] = useState(false);
  const [sort, setSort] = useState<"name" | "updated">("name");
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);

  const duplicateNames = useMemo(() => {
    const counts = new Map<string, number>();
    for (const variable of variables) {
      if (variable.status !== "ACTIVE") continue;
      counts.set(variable.name, (counts.get(variable.name) ?? 0) + 1);
    }
    return new Set([...counts.entries()].filter(([, count]) => count > 1).map(([name]) => name));
  }, [variables]);

  const filtered = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return variables
      .filter((variable) => {
        if (needle !== "" && !`${variable.name} ${variable.description ?? ""}`.toLowerCase().includes(needle)) return false;
        if (classification !== "all" && variable.classification !== classification) return false;
        if (onlyRequired && !variable.required) return false;
        if (onlyDuplicates && !duplicateNames.has(variable.name)) return false;
        return true;
      })
      .sort((a, b) => (sort === "name" ? a.name.localeCompare(b.name) : b.updatedAt.getTime() - a.updatedAt.getTime()));
  }, [variables, query, classification, onlyRequired, onlyDuplicates, sort, duplicateNames]);

  function toggleReveal(variable: DecryptedEnvVar): void {
    setRevealed((prev) => {
      const next = new Set(prev);
      if (next.has(variable.id)) {
        next.delete(variable.id);
      } else {
        next.add(variable.id);
        reportVaultEvent("SECRET_REVEALED", { field: `envvar:${variable.id}` });
      }
      return next;
    });
  }

  async function copyValue(variable: DecryptedEnvVar): Promise<void> {
    try {
      await copyWithAutoClear(variable.value, meta?.clipboardSeconds ?? 30);
      reportVaultEvent("SECRET_COPIED", { field: `envvar:${variable.id}` });
      setCopiedId(variable.id);
      setTimeout(() => setCopiedId(null), 3000);
    } catch {
      // el navegador puede denegar el portapapeles; la UI no se rompe
    }
  }

  async function handleDelete(id: string): Promise<void> {
    try {
      await deleteEnvVar(id);
      await refresh();
      onDeleted();
    } catch {
      // 404/409: el estado se recupera con refresh
    }
    setConfirmDelete(null);
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <input className="vk-input max-w-48 text-sm" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("common.search")} />
        <select className="vk-input max-w-44 text-sm" value={classification} onChange={(e) => setClassification(e.target.value as ClassificationFilter)}>
          <option value="all">{t("envmgr.allClassifications")}</option>
          {(["SECRET", "PUBLIC_CONFIG", "INTERNAL_CONFIG", "OPTIONAL"] as const).map((c) => (
            <option key={c} value={c}>
              {t(`envmgr.class.${c}`)}
            </option>
          ))}
        </select>
        <label className="flex items-center gap-1 text-xs">
          <input type="checkbox" checked={onlyRequired} onChange={(e) => setOnlyRequired(e.target.checked)} />
          {t("envmgr.onlyRequired")}
        </label>
        <label className="flex items-center gap-1 text-xs">
          <input type="checkbox" checked={onlyDuplicates} onChange={(e) => setOnlyDuplicates(e.target.checked)} />
          {t("envmgr.onlyDuplicates")}
        </label>
        <select className="vk-input max-w-36 text-sm" value={sort} onChange={(e) => setSort(e.target.value as "name" | "updated")}>
          <option value="name">{t("envmgr.sortName")}</option>
          <option value="updated">{t("envmgr.sortUpdated")}</option>
        </select>
      </div>

      {filtered.length === 0 ? (
        <p className="vk-muted text-sm">{t("envmgr.noVars")}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-[var(--vk-border)]">
          {filtered.map((variable) => {
            const isRevealed = revealed.has(variable.id);
            return (
              <li key={variable.id} className="flex flex-col gap-1 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-mono text-sm font-medium">
                      <input
                        type="checkbox"
                        className="mr-2"
                        checked={selectedIds.has(variable.id)}
                        onChange={() => onToggleSelect(variable.id)}
                        aria-label={t("envmgr.selectForExport")}
                      />
                      {variable.name}
                      {variable.required && <span className="ml-1 text-[var(--vk-warning)]">*</span>}
                      {duplicateNames.has(variable.name) && <span className="ml-1 text-xs text-[var(--vk-warning)]">({t("envmgr.duplicate")})</span>}
                    </p>
                    <p className="vk-muted mt-0.5 text-xs">
                      {t(`envmgr.class.${variable.classification}`)} · {t(`envmgr.type.${variable.varType}`)}
                      {variable.description !== null && ` · ${variable.description}`}
                      {" · "}
                      {t("envmgr.updated")}: {variable.updatedAt.toISOString().slice(0, 10)}
                      {variable.rotatedAt !== null && ` · ${t("envmgr.rotated")}: ${variable.rotatedAt.toISOString().slice(0, 10)}`}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      aria-label={isRevealed ? t("common.hide") : t("common.reveal")}
                      className="vk-muted rounded p-1 hover:bg-[var(--vk-surface)]"
                      onClick={() => toggleReveal(variable)}
                    >
                      {isRevealed ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                    <button
                      type="button"
                      aria-label={t("common.copy")}
                      className="vk-muted rounded p-1 hover:bg-[var(--vk-surface)]"
                      onClick={() => void copyValue(variable)}
                    >
                      <Copy size={14} />
                    </button>
                    <button type="button" aria-label={t("common.edit")} className="vk-muted rounded p-1 hover:bg-[var(--vk-surface)]" onClick={() => onEdit(variable)}>
                      <Pencil size={14} />
                    </button>
                    <button type="button" aria-label={t("viewer.history")} className="vk-muted rounded p-1 hover:bg-[var(--vk-surface)]" onClick={() => onHistory(variable)}>
                      <History size={14} />
                    </button>
                    <button
                      type="button"
                      aria-label={t("common.delete")}
                      className="vk-muted rounded p-1 text-[var(--vk-danger)] hover:bg-[var(--vk-surface)]"
                      onClick={() => setConfirmDelete(variable.id)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
                <p className="min-w-0 break-all font-mono text-xs">
                  {copiedId === variable.id && <span className="vk-muted mr-2">{t("common.copied", { seconds: String(meta?.clipboardSeconds ?? 30) })}</span>}
                  {!isRevealed ? "•".repeat(Math.min(variable.value.length, 20) || 4) : variable.value}
                </p>
                {confirmDelete === variable.id && (
                  <p className="text-xs text-[var(--vk-danger)]">
                    <button type="button" className="underline" onClick={() => void handleDelete(variable.id)}>
                      {t("envmgr.confirmVarDelete")}
                    </button>
                    <button type="button" className="vk-muted ml-3 underline" onClick={() => setConfirmDelete(null)}>
                      {t("common.cancel")}
                    </button>
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
