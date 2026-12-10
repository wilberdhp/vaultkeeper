"use client";

// F5-05 — Export de .env: plantilla (solo nombres, sin confirmación) o
// completo (valores reales: exige desbloqueo — implícito — y confirmación
// explícita con advertencia). El servidor NUNCA recibe la exportación
// (ADR-08): se genera en cliente y se descarga por Blob.
import { useMemo, useState } from "react";
import { serializeEnvFile, toSerializable } from "@/modules/env/dotenv";
import { downloadTextFile, reportVaultEvent } from "@/lib/client/api";
import { useI18n } from "@/i18n/provider";
import type { DecryptedEnvironment, DecryptedEnvVar } from "@/stores/vault-types";

interface ExportPanelProps {
  environment: DecryptedEnvironment;
  envVars: DecryptedEnvVar[];
  /** Selección de la tabla (F5-05: «selección de variables o entorno completo»). */
  selectedIds: Set<string>;
  onDone: () => void;
}

export function ExportPanel({ environment, envVars, selectedIds, onDone }: ExportPanelProps) {
  const { t } = useI18n();
  const [mode, setMode] = useState<"template" | "full">("template");
  const [scope, setScope] = useState<"selection" | "all">(selectedIds.size > 0 ? "selection" : "all");
  const [acknowledged, setAcknowledged] = useState(false);
  const [busy, setBusy] = useState(false);

  const activeVars = useMemo(() => envVars.filter((v) => v.environmentId === environment.id && v.status === "ACTIVE"), [envVars, environment.id]);
  const chosen = useMemo(
    () => (scope === "selection" && selectedIds.size > 0 ? activeVars.filter((v) => selectedIds.has(v.id)) : activeVars),
    [scope, selectedIds, activeVars],
  );
  const content = useMemo(() => serializeEnvFile(toSerializable(chosen), mode === "template"), [chosen, mode]);

  async function handleExport(): Promise<void> {
    setBusy(true);
    try {
      const suffix = mode === "template" ? ".template" : "";
      await downloadTextFile(`${envLabel(environment)}.env${suffix}`, content);
      reportVaultEvent("ENV_EXPORT", { count: String(chosen.length), mode });
      onDone();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-4 text-sm">
        <label className="flex items-center gap-2">
          <input type="radio" checked={mode === "template"} onChange={() => setMode("template")} />
          {t("envmgr.exportTemplate")}
        </label>
        <label className="flex items-center gap-2">
          <input type="radio" checked={mode === "full"} onChange={() => setMode("full")} />
          {t("envmgr.exportFull")}
        </label>
      </div>
      <div className="flex flex-wrap gap-4 text-sm">
        <label className="flex items-center gap-2">
          <input type="radio" checked={scope === "all"} onChange={() => setScope("all")} />
          {t("envmgr.exportAll", { count: String(activeVars.length) })}
        </label>
        <label className="flex items-center gap-2">
          <input type="radio" checked={scope === "selection"} onChange={() => setScope("selection")} disabled={selectedIds.size === 0} />
          {t("envmgr.exportSelection", { count: String(selectedIds.size) })}
        </label>
      </div>

      <pre className="max-h-40 overflow-auto rounded bg-[var(--vk-surface)] p-3 font-mono text-xs">
        {content.length > 0 ? content : t("envmgr.exportEmpty")}
      </pre>

      {mode === "full" && (
        <label className="flex items-start gap-2 text-xs">
          <input type="checkbox" checked={acknowledged} onChange={(e) => setAcknowledged(e.target.checked)} />
          <span>{t("envmgr.exportWarning")}</span>
        </label>
      )}

      <div className="flex gap-2">
        <button
          type="button"
          className="vk-btn-primary text-sm"
          disabled={busy || chosen.length === 0 || (mode === "full" && !acknowledged)}
          onClick={() => void handleExport()}
        >
          {t("envmgr.exportDownload")}
        </button>
        <button type="button" className="vk-btn-ghost text-sm" onClick={onDone} disabled={busy}>
          {t("common.close")}
        </button>
      </div>
    </div>
  );
}

function envLabel(environment: DecryptedEnvironment): string {
  return environment.envType === "CUSTOM" ? (environment.customName ?? "custom").toLowerCase().replace(/[^a-z0-9_-]/g, "-") : environment.envType.toLowerCase();
}
