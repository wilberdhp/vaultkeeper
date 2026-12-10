"use client";

// F5-06 — Comparación de entornos: nombres, estados y obligatorias ausentes.
// Los valores NUNCA se muestran por defecto: el revelado es explícito por
// fila (y se audita como el resto de secretos).
import { useMemo, useState } from "react";
import { compareEnvironments } from "@/modules/env/compare";
import { copyWithAutoClear, reportVaultEvent } from "@/lib/client/api";
import { useVaultStore } from "@/stores/vault-store";
import { useI18n } from "@/i18n/provider";
import type { DecryptedEnvironment } from "@/stores/vault-types";

interface ComparePanelProps {
  environments: DecryptedEnvironment[];
  defaultEnvId: string;
}

export function ComparePanel({ environments, defaultEnvId }: ComparePanelProps) {
  const { t } = useI18n();
  const envVars = useVaultStore((s) => s.envVars);
  const meta = useVaultStore((s) => s.meta);

  const [envA, setEnvA] = useState(defaultEnvId);
  const [envB, setEnvB] = useState(environments.find((e) => e.id !== defaultEnvId)?.id ?? defaultEnvId);
  const [revealed, setRevealed] = useState<Set<string>>(new Set());

  const rows = useMemo(
    () => compareEnvironments(envVars.filter((v) => v.environmentId === envA), envVars.filter((v) => v.environmentId === envB)),
    [envVars, envA, envB],
  );
  const varsA = useMemo(() => envVars.filter((v) => v.environmentId === envA), [envVars, envA]);
  const varsB = useMemo(() => envVars.filter((v) => v.environmentId === envB), [envVars, envB]);

  function valueOf(envId: string, name: string): { value: string; id: string } | null {
    const source = envId === envA ? varsA : varsB;
    const found = source.find((v) => v.status === "ACTIVE" && v.name === name);
    return found === undefined ? null : { value: found.value, id: found.id };
  }

  function reveal(key: string, id: string): void {
    setRevealed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
        reportVaultEvent("SECRET_REVEALED", { field: `envvar:${id}` });
      }
      return next;
    });
  }

  async function copyValue(id: string, value: string): Promise<void> {
    try {
      await copyWithAutoClear(value, meta?.clipboardSeconds ?? 30);
      reportVaultEvent("SECRET_COPIED", { field: `envvar:${id}` });
    } catch {
      // denegación del portapapeles: silencio deliberado
    }
  }

  const statusLabel: Record<string, string> = {
    same: t("envmgr.diffSame"),
    different: t("envmgr.diffDifferent"),
    onlyA: t("envmgr.diffOnlyA"),
    onlyB: t("envmgr.diffOnlyB"),
  };
  const statusColor: Record<string, string> = {
    same: "vk-muted",
    different: "text-[var(--vk-warning)]",
    onlyA: "text-[var(--vk-danger)]",
    onlyB: "text-[var(--vk-danger)]",
  };

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-2">
        <select className="vk-input max-w-52 text-sm" value={envA} onChange={(e) => setEnvA(e.target.value)}>
          {environments.map((env) => (
            <option key={env.id} value={env.id}>
              {t(`envmgr.env.${env.envType}`)}
              {env.customName !== null && ` · ${env.customName}`}
            </option>
          ))}
        </select>
        <span className="self-center text-sm">↔</span>
        <select className="vk-input max-w-52 text-sm" value={envB} onChange={(e) => setEnvB(e.target.value)}>
          {environments.map((env) => (
            <option key={env.id} value={env.id}>
              {t(`envmgr.env.${env.envType}`)}
              {env.customName !== null && ` · ${env.customName}`}
            </option>
          ))}
        </select>
      </div>

      {rows.length === 0 ? (
        <p className="vk-muted text-sm">{t("envmgr.diffEmpty")}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-[var(--vk-border)] text-sm">
          {rows.map((row) => {
            const sideA = valueOf(envA, row.name);
            const sideB = valueOf(envB, row.name);
            return (
              <li key={row.name} className="flex flex-col gap-1 py-2">
                <p className="flex flex-wrap items-center gap-2 font-mono text-xs">
                  {row.name}
                  <span className={statusColor[row.status]}>({statusLabel[row.status]})</span>
                  {(row.emptyA || row.emptyB) && <span className="vk-muted">({t("envmgr.diffEmptyValue")})</span>}
                  {row.requiredMissingInB && <span className="text-[var(--vk-danger)]">({t("envmgr.diffRequiredMissingB")})</span>}
                  {row.requiredMissingInA && <span className="text-[var(--vk-danger)]">({t("envmgr.diffRequiredMissingA")})</span>}
                </p>
                <div className="grid gap-1 md:grid-cols-2">
                  {(
                    [
                      [envA, sideA, row.emptyA],
                      [envB, sideB, row.emptyB],
                    ] as const
                  ).map(([envId, side, isEmpty]) => {
                    const key = `${envId}:${row.name}`;
                    const showValue = side !== null && revealed.has(key);
                    return (
                      <div key={key} className="flex items-center justify-between gap-2 rounded bg-[var(--vk-surface)] px-2 py-1">
                        <span className="min-w-0 break-all font-mono text-xs">
                          {side === null ? "—" : isEmpty ? <em className="vk-muted">{t("envmgr.diffEmptyValue")}</em> : !showValue ? "••••••" : side.value}
                        </span>
                        {side !== null && (
                          <span className="flex shrink-0 gap-1 text-xs">
                            <button type="button" className="vk-muted underline" onClick={() => reveal(key, side.id)}>
                              {showValue ? t("common.hide") : t("common.reveal")}
                            </button>
                            <button type="button" className="vk-muted underline" onClick={() => void copyValue(side.id, side.value)}>
                              {t("common.copy")}
                            </button>
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
