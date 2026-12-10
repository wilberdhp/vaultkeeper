"use client";

// F4-04 — Centro de Seguridad: score de la bóveda, contraseñas
// reutilizadas/débiles/viejas y alertas de expiración/rotación. TODO se
// calcula en el cliente (SEC-08): el análisis zxcvbn es 100 % local y ninguna
// métrica ni título sale del dispositivo. La comprobación de filtraciones
// (HIBP) vive en /analyzer por su consentimiento explícito.
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { MobileNav } from "@/components/layout/sidebar";
import { secretValueFields } from "@/modules/vault/item-payloads";
import {
  collectAlerts,
  reusedPasswordGroups,
  staleSecretIds,
  vaultScore,
  type SecretAlert,
} from "@/modules/security/alerts";
import { analyzePassword } from "@/modules/analyzer/zxcvbn";
import { useVaultStore } from "@/stores/vault-store";
import { useI18n } from "@/i18n/provider";

interface AlertListProps {
  title: string;
  alerts: SecretAlert[];
  tone: "danger" | "warning";
}

function AlertList({ title, alerts, tone }: AlertListProps) {
  const { t } = useI18n();
  if (alerts.length === 0) return null;
  const color = tone === "danger" ? "text-[var(--vk-danger)]" : "text-[var(--vk-warning)]";
  return (
    <div>
      <p className={`mb-2 text-sm font-medium ${color}`}>
        {title} ({alerts.length})
      </p>
      <ul className="flex flex-col gap-1">
        {alerts.map((alert) => (
          <li key={alert.itemId} className="flex items-center justify-between gap-2 rounded bg-[var(--vk-surface)] px-3 py-2 text-sm">
            <span className="min-w-0 truncate">
              <Link href={`/vault/${alert.itemId}`} className="hover:underline">
                {alert.title}
              </Link>
              <span className="vk-muted"> · {t(`type.${alert.itemType}`)}</span>
            </span>
            <span className="vk-muted shrink-0 font-mono text-xs">{alert.detail}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function SecurityCenterPage() {
  const { t } = useI18n();
  const items = useVaultStore((s) => s.items);
  const meta = useVaultStore((s) => s.meta);

  const now = Date.now();
  const alerts = useMemo(() => collectAlerts(items, now), [items, now]);
  const reused = useMemo(() => reusedPasswordGroups(items), [items]);
  const stale = useMemo(() => staleSecretIds(items, now), [items, now]);

  const [weakIds, setWeakIds] = useState<Set<string>>(new Set());
  const [scanning, setScanning] = useState(true);

  // Análisis zxcvbn LOCAL de cada valor secreto (score ≤ 2 → débil).
  useEffect(() => {
    let cancelled = false;
    void (async () => {
      const weak = new Set<string>();
      const candidates = items.filter((i) => {
        if (i.deleted) return false;
        const field = secretValueFields[i.itemType];
        if (field === null) return false;
        return String(i.payload[field] ?? "") !== "";
      });
      for (const item of candidates) {
        const field = secretValueFields[item.itemType];
        const value = String(item.payload[field as string] ?? "");
        try {
          const result = await analyzePassword(value);
          if (result.score <= 2) weak.add(item.id);
        } catch {
          // un fallo de análisis no bloquea el resto
        }
      }
      if (!cancelled) {
        setWeakIds(weak);
        setScanning(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [items]);

  const expiredIds = new Set(alerts.expired.map((a) => a.itemId));
  const overdueIds = new Set(alerts.rotationOverdue.map((a) => a.itemId));
  const reusedIds = new Set(reused.flatMap((group) => group.itemIds));
  const score = vaultScore({
    weak: weakIds,
    reused: reusedIds,
    stale,
    expired: expiredIds,
    overdue: overdueIds,
  });

  const autoLockOk = (meta?.autoLockMinutes ?? 5) <= 5;
  const clipboardOk = (meta?.clipboardSeconds ?? 30) <= 30;
  const hasData = items.filter((i) => !i.deleted).length > 0;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <MobileNav />
      <header>
        <h1 className="text-2xl font-semibold">{t("sec.title")}</h1>
        <p className="vk-muted mt-1 text-sm">{t("sec.note")}</p>
      </header>

      {!hasData ? (
        <p className="vk-muted text-sm">{t("sec.empty")}</p>
      ) : (
        <>
          <section className="vk-panel rounded-2xl p-6">
            <div className="flex items-baseline gap-3">
              <span className="text-4xl font-semibold">{score.score}</span>
              <span className="vk-muted text-sm">/ 100 · {t("sec.score")}</span>
            </div>
            <p className="vk-muted mt-2 text-xs">{t("sec.scoreNote")}</p>
            <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5">
              {(
                [
                  ["weak", weakIds.size, scanning],
                  ["reused", reused.length, false],
                  ["stale", stale.size, false],
                  ["expired", alerts.expired.length, false],
                  ["overdue", alerts.rotationOverdue.length, false],
                ] as const
              ).map(([key, count, busy]) => (
                <div key={key} className="rounded bg-[var(--vk-surface)] px-3 py-2 text-center">
                  <p className="text-sm font-semibold">{busy ? "…" : count}</p>
                  <p className="vk-muted text-xs">{t(`sec.factor.${key}`)}</p>
                </div>
              ))}
            </div>
          </section>

          <section className="vk-panel flex flex-col gap-4 rounded-2xl p-6">
            <AlertList title={t("sec.section.expired")} alerts={alerts.expired} tone="danger" />
            <AlertList title={t("sec.section.expiring")} alerts={alerts.expiringSoon} tone="warning" />
            <AlertList title={t("sec.section.overdue")} alerts={alerts.rotationOverdue} tone="warning" />

            {reused.length > 0 && (
              <div>
                <p className="mb-2 text-sm font-medium text-[var(--vk-warning)]">
                  {t("sec.section.reused")} ({reused.length})
                </p>
                <ul className="flex flex-col gap-1">
                  {reused.map((group) => (
                    <li key={group.itemIds.join(",")} className="rounded bg-[var(--vk-surface)] px-3 py-2 text-sm">
                      {group.titles.map((title, i) => (
                        <span key={group.itemIds[i]}>
                          {i > 0 && " · "}
                          <Link href={`/vault/${group.itemIds[i]}`} className="hover:underline">
                            {title}
                          </Link>
                        </span>
                      ))}
                      <span className="vk-muted"> ({t("sec.reusedCount", { count: String(group.itemIds.length) })})</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {!scanning && weakIds.size > 0 && (
              <div>
                <p className="mb-2 text-sm font-medium text-[var(--vk-warning)]">
                  {t("sec.section.weak")} ({weakIds.size})
                </p>
                <ul className="flex flex-col gap-1">
                  {items
                    .filter((i) => weakIds.has(i.id))
                    .map((item) => (
                      <li key={item.id} className="rounded bg-[var(--vk-surface)] px-3 py-2 text-sm">
                        <Link href={`/vault/${item.id}`} className="hover:underline">
                          {item.title}
                        </Link>
                        <span className="vk-muted"> · {t(`type.${item.itemType}`)}</span>
                      </li>
                    ))}
                </ul>
              </div>
            )}
            {scanning && <p className="vk-muted text-xs">{t("sec.scanning")}</p>}

            {alerts.expired.length + alerts.expiringSoon.length + alerts.rotationOverdue.length === 0 &&
              reused.length === 0 &&
              !scanning &&
              weakIds.size === 0 &&
              stale.size === 0 && <p className="text-sm text-[var(--vk-success)]">{t("sec.allGood")}</p>}
          </section>

          <section className="vk-panel rounded-2xl p-6">
            <h2 className="mb-3 text-sm font-semibold">{t("sec.config.title")}</h2>
            <ul className="flex flex-col gap-2 text-sm">
              <li className="flex items-center justify-between gap-2 rounded bg-[var(--vk-surface)] px-3 py-2">
                <span>{t("sec.config.autoLock")}</span>
                <span className={autoLockOk ? "text-[var(--vk-success)]" : "text-[var(--vk-warning)]"}>
                  {meta?.autoLockMinutes ?? 5} min {autoLockOk ? "✓" : "!"}
                </span>
              </li>
              <li className="flex items-center justify-between gap-2 rounded bg-[var(--vk-surface)] px-3 py-2">
                <span>{t("sec.config.clipboard")}</span>
                <span className={clipboardOk ? "text-[var(--vk-success)]" : "text-[var(--vk-warning)]"}>
                  {meta?.clipboardSeconds ?? 30} s {clipboardOk ? "✓" : "!"}
                </span>
              </li>
            </ul>
            <p className="vk-muted mt-3 text-xs">
              {t("sec.hibpLink")}{" "}
              <Link href="/analyzer" className="underline">
                /analyzer
              </Link>
            </p>
          </section>
        </>
      )}
    </div>
  );
}
