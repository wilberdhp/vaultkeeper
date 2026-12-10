"use client";

// F2-02 — 10 indicadores en tiempo real, calculados en el cliente (aging.ts).
import { dashboardIndicators } from "@/modules/vault/aging";
import { useVaultStore } from "@/stores/vault-store";
import { useI18n } from "@/i18n/provider";

export function Indicators() {
  const { t } = useI18n();
  const items = useVaultStore((s) => s.items);
  const indicators = dashboardIndicators(items);

  const cards: { value: number; label: string; warn?: boolean }[] = [
    { value: indicators.totalItems, label: t("dash.ind.total") },
    { value: indicators.credentials, label: t("dash.ind.credentials") },
    { value: indicators.keysAndTokens, label: t("dash.ind.keysAndTokens") },
    { value: indicators.notes, label: t("dash.ind.notes") },
    { value: indicators.techCredentials, label: t("dash.ind.tech") },
    { value: indicators.sshKeys, label: t("dash.ind.ssh") },
    { value: indicators.envVariables, label: t("dash.ind.env") },
    { value: indicators.projects, label: t("dash.ind.projects") },
    { value: indicators.stalePasswords, label: t("dash.ind.stale"), warn: indicators.stalePasswords > 0 },
    { value: indicators.favorites, label: t("dash.ind.favorites") },
  ];

  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
      {cards.map(({ value, label, warn }) => (
        <div key={label} className="vk-panel rounded-xl p-4">
          <p className={`text-2xl font-semibold ${warn === true ? "text-[var(--vk-warning)]" : ""}`}>{value}</p>
          <p className="vk-muted mt-1 text-xs">{label}</p>
        </div>
      ))}
    </div>
  );
}
