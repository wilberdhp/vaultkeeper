"use client";

// F5-08 — Indicadores de seguridad .env del proyecto. Regla §10.8: la
// antigüedad se informa como hecho («sin cambios ≥90 días»), nunca como
// compromiso. Solo nombres y contadores, jamás valores.
import { useMemo } from "react";
import { computeEnvIndicators, type EnvIndicators } from "@/modules/env/indicators";
import { useVaultStore } from "@/stores/vault-store";
import { useI18n } from "@/i18n/provider";
import type { DecryptedEnvironment } from "@/stores/vault-types";

interface EnvIndicatorsPanelProps {
  environments: DecryptedEnvironment[];
}

type IndicatorKey = "stale" | "noDescription" | "duplicated" | "exposed" | "missing" | "rotation";

export function EnvIndicatorsPanel({ environments }: EnvIndicatorsPanelProps) {
  const { t } = useI18n();
  const envVars = useVaultStore((s) => s.envVars);

  const indicators: EnvIndicators = useMemo(
    () => computeEnvIndicators(environments, envVars.filter((v) => environments.some((e) => e.id === v.environmentId)), Date.now()),
    [environments, envVars],
  );

  const sections: { key: IndicatorKey; items: EnvIndicators[IndicatorKey] }[] = [
    { key: "stale", items: indicators.stale },
    { key: "noDescription", items: indicators.noDescription },
    { key: "duplicated", items: indicators.duplicated },
    { key: "exposed", items: indicators.exposed },
    { key: "missing", items: indicators.missing },
    { key: "rotation", items: indicators.rotation },
  ];

  function envName(environmentId: string): string {
    const env = environments.find((e) => e.id === environmentId);
    if (env === undefined) return "";
    return t(`envmgr.env.${env.envType}`) + (env.customName !== null ? ` · ${env.customName}` : "");
  }

  const total = sections.reduce((sum, section) => sum + (section.items as unknown[]).length, 0);

  return (
    <div className="flex flex-col gap-2">
      <p className="vk-muted text-xs">{t("envmgr.indicatorsNote")}</p>
      {total === 0 ? (
        <p className="text-sm text-[var(--vk-success)]">{t("envmgr.indicatorsClean")}</p>
      ) : (
        <ul className="grid gap-2 sm:grid-cols-2">
          {sections.map((section) => {
            const count = (section.items as unknown[]).length;
            if (count === 0) return null;
            return (
              <li key={section.key} className="rounded bg-[var(--vk-surface)] p-3 text-sm">
                <p className="font-medium">
                  {t(`envmgr.indicator.${section.key}`)} ({count})
                </p>
                <p className="vk-muted mt-1 break-words text-xs">
                  {(section.items as { name: string; presentIn?: string; missingIn?: string; environmentId?: string }[])
                    .map((item) =>
                      item.missingIn !== undefined && item.presentIn !== undefined
                        ? `${item.name}: ${envName(item.presentIn)} → ${envName(item.missingIn)}`
                        : `${item.name}${item.environmentId !== undefined ? ` (${envName(item.environmentId)})` : ""}`,
                    )
                    .join(" · ")}
                </p>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
