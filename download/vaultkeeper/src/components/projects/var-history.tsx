"use client";

// F5-07 — Historial de una variable: versiones descifradas bajo demanda (los
// sobres comparten el AAD `var:<id>`), comparación contra el estado actual
// (nombre/valor/descripción) y restauración (genera versión nueva en
// servidor). Los valores solo se revelan explícitamente.
import { useEffect, useMemo, useState } from "react";
import { decryptFromEnvelope } from "@/modules/crypto/keys";
import { parseEnvelope } from "@/modules/crypto/envelope";
import { aadForItem } from "@/modules/crypto/aad";
import { restoreEnvVarVersion } from "@/lib/client/api";
import { useVaultStore } from "@/stores/vault-store";
import { useI18n } from "@/i18n/provider";
import type { VersionDto } from "@/types/vault";

interface DecryptedSnapshot {
  name: string;
  value: string;
  description: string | null;
}

interface VarHistoryProps {
  variableId: string;
  variableName: string;
  onClose: () => void;
}

export function VarHistory({ variableId, variableName, onClose }: VarHistoryProps) {
  const { t } = useI18n();
  const dataKey = useVaultStore((s) => s.dataKey);
  const meta = useVaultStore((s) => s.meta);
  const versions = useVaultStore((s) => s.versions);
  const envVars = useVaultStore((s) => s.envVars);
  const refresh = useVaultStore((s) => s.refresh);

  const current = envVars.find((v) => v.id === variableId);
  const varVersions = useMemo(
    () =>
      versions
        .filter((v: VersionDto) => v.envVarId === variableId && v.parentType === "ENV_VARIABLE")
        .sort((a, b) => b.versionNo - a.versionNo),
    [versions, variableId],
  );

  const [snapshots, setSnapshots] = useState<Record<string, DecryptedSnapshot | "corrupt">>({});
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      if (dataKey === null || meta === null) return;
      const aad = aadForItem({ vaultId: meta.vaultId, recordId: `var:${variableId}` });
      const out: Record<string, DecryptedSnapshot | "corrupt"> = {};
      for (const version of varVersions) {
        try {
          const bundle: unknown = JSON.parse(version.payloadEnc);
          const { nameEnc, valueEnc, descriptionEnc } = bundle as {
            nameEnc: string;
            valueEnc: string;
            descriptionEnc: string | null;
          };
          const [name, value] = await Promise.all([
            decryptFromEnvelope(dataKey, parseEnvelope(nameEnc), aad),
            decryptFromEnvelope(dataKey, parseEnvelope(valueEnc), aad),
          ]);
          const description =
            descriptionEnc === null ? null : await decryptFromEnvelope(dataKey, parseEnvelope(descriptionEnc), aad);
          out[version.id] = { name, value, description };
        } catch {
          out[version.id] = "corrupt";
        }
      }
      if (!cancelled) setSnapshots(out);
    })();
    return () => {
      cancelled = true;
    };
  }, [varVersions, dataKey, meta, variableId]);

  function changedFields(version: VersionDto): string[] {
    const snapshot = snapshots[version.id];
    if (snapshot === undefined || snapshot === "corrupt" || current === undefined) return [];
    const changed: string[] = [];
    if (snapshot.name !== current.name) changed.push(t("envmgr.varName"));
    if (snapshot.value !== current.value) changed.push(t("envmgr.varValue"));
    if (snapshot.description !== (current.description ?? "")) changed.push(t("envmgr.description"));
    return changed;
  }

  async function handleRestore(versionId: string): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      await restoreEnvVarVersion(variableId, versionId);
      await refresh();
    } catch {
      setError(t("errors.generic"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm font-medium">
        {t("envmgr.historyOf", { name: variableName })}
        <span className="vk-muted"> · {t("envmgr.historyCount", { count: String(varVersions.length) })}</span>
      </p>
      {varVersions.length === 0 ? (
        <p className="vk-muted text-sm">{t("envmgr.historyEmpty")}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-[var(--vk-border)] text-sm">
          {varVersions.map((version) => {
            const snapshot = snapshots[version.id];
            const isRevealed = revealed.has(version.id);
            return (
              <li key={version.id} className="flex flex-col gap-1 py-2">
                <p className="text-xs">
                  <span className="font-medium">v{version.versionNo}</span>
                  <span className="vk-muted"> · {t(`envmgr.reason.${version.changeReason}`)} · {version.createdAt.slice(0, 16).replace("T", " ")}</span>
                  {changedFields(version).length > 0 && (
                    <span className="ml-1 text-[var(--vk-warning)]">({t("envmgr.changedFields", { fields: changedFields(version).join(", ") })})</span>
                  )}
                </p>
                <p className="font-mono text-xs">
                  {snapshot === undefined && <span className="vk-muted">…</span>}
                  {snapshot === "corrupt" && <span className="text-[var(--vk-danger)]">{t("vault.corruptWarning", { count: 1 })}</span>}
                  {typeof snapshot === "object" && (
                    <>
                      {isRevealed ? snapshot.value : "•".repeat(Math.min(snapshot.value.length, 16) || 4)}
                      {snapshot.description !== null && <span className="vk-muted"> · {snapshot.description}</span>}
                    </>
                  )}
                </p>
                <div className="flex gap-3 text-xs">
                  {typeof snapshot === "object" && (
                    <button
                      type="button"
                      className="vk-muted underline"
                      onClick={() =>
                        setRevealed((prev) => {
                          const next = new Set(prev);
                          if (next.has(version.id)) next.delete(version.id);
                          else next.add(version.id);
                          return next;
                        })
                      }
                    >
                      {isRevealed ? t("common.hide") : t("common.reveal")}
                    </button>
                  )}
                  {typeof snapshot === "object" && (
                    <button type="button" className="underline text-[var(--vk-warning)]" disabled={busy} onClick={() => void handleRestore(version.id)}>
                      {t("envmgr.restoreVersion")}
                    </button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {error !== null && <p className="vk-danger text-sm">{error}</p>}
      <button type="button" className="vk-btn-ghost text-sm self-start" onClick={onClose}>
        {t("common.close")}
      </button>
    </div>
  );
}
