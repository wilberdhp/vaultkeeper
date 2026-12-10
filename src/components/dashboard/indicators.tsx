"use client";

// F2-02/F4-04/F5-08/F6-07 — Indicadores en tiempo real, calculados en el
// cliente (aging.ts + alerts.ts). Las variables .env (F5) cuentan activas;
// las alertas de expiración/rotación se ocultan si las notificaciones están
// desactivadas (preferencia F6-07).
import { dashboardIndicators } from "@/modules/vault/aging";
import { collectAlerts } from "@/modules/security/alerts";
import { usePreferencesStore } from "@/stores/preferences-store";
import { useVaultStore } from "@/stores/vault-store";
import { useI18n } from "@/i18n/provider";

export function Indicators() {
  const { t } = useI18n();
  const items = useVaultStore((s) => s.items);
  const projects = useVaultStore((s) => s.projects);
  const envVars = useVaultStore((s) => s.envVars);
  const notifications = usePreferencesStore((s) => s.notifications);
  const indicators = dashboardIndicators(items, projects.length);
  const alerts = collectAlerts(items, Date.now());
  const activeEnvVars = envVars.filter((v) => v.status === "ACTIVE").length;

  const cards: { value: number; label: string; warn?: boolean }[] = [
    { value: indicators.totalItems, label: t("dash.ind.total") },
    { value: indicators.credentials, label: t("dash.ind.credentials") },
    { value: indicators.keysAndTokens, label: t("dash.ind.keysAndTokens") },
    { value: indicators.notes, label: t("dash.ind.notes") },
    { value: indicators.techCredentials, label: t("dash.ind.tech") },
    { value: indicators.sshKeys, label: t("dash.ind.ssh") },
    { value: projects.length, label: t("dash.ind.projects") },
    { value: activeEnvVars, label: t("dash.ind.env") },
    { value: indicators.stalePasswords, label: t("dash.ind.stale"), warn: indicators.stalePasswords > 0 },
    ...(notifications
      ? [
          { value: alerts.expired.length + alerts.expiringSoon.length, label: t("dash.ind.expiring"), warn: alerts.expired.length > 0 },
          { value: alerts.rotationOverdue.length, label: t("dash.ind.overdue"), warn: alerts.rotationOverdue.length > 0 },
        ]
      : []),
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
