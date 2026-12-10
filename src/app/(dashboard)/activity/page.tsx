"use client";

// F2 — Actividad: listado de auditoría + verificación de la cadena de hashes.
import { useCallback, useEffect, useState } from "react";
import { MobileNav } from "@/components/layout/sidebar";
import { useI18n } from "@/i18n/provider";
import type { AuditEntryDto } from "@/types/vault";

interface ChainResult {
  valid: boolean;
  total: number;
  brokenAtIndex: number | null;
}

export default function ActivityPage() {
  const { t } = useI18n();
  const [entries, setEntries] = useState<AuditEntryDto[] | null>(null);
  const [chain, setChain] = useState<ChainResult | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async (): Promise<void> => {
    try {
      const response = await fetch("/api/v1/audit?limit=100", { credentials: "same-origin" });
      if (!response.ok) return;
      const body = (await response.json()) as { entries: AuditEntryDto[] };
      setEntries(body.entries);
    } catch {
      setEntries([]);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function verify(): Promise<void> {
    setBusy(true);
    try {
      const response = await fetch("/api/v1/audit?verify=1", { credentials: "same-origin" });
      if (response.ok) {
        setChain((await response.json()) as ChainResult);
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5">
      <MobileNav />
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{t("activity.title")}</h1>
          <p className="vk-muted mt-1 text-sm">{t("activity.subtitle")}</p>
        </div>
        <button type="button" className="vk-btn-primary text-sm" disabled={busy} onClick={() => void verify()}>
          {busy ? t("common.loading") : t("activity.verify")}
        </button>
      </header>

      {chain !== null && (
        <p className={`text-sm ${chain.valid ? "text-[var(--vk-success)]" : "vk-danger"}`}>
          {chain.valid
            ? t("activity.chainOk", { total: chain.total })
            : t("activity.chainBroken", { index: chain.brokenAtIndex ?? "?" })}
        </p>
      )}

      {entries === null ? (
        <p className="vk-muted text-sm">{t("common.loading")}</p>
      ) : entries.length === 0 ? (
        <p className="vk-muted text-sm">{t("activity.noEntries")}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {entries.map((entry) => (
            <li key={entry.id} className="vk-panel rounded-lg px-4 py-3 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-medium">
                  {t(`audit.${entry.action}`) !== `audit.${entry.action}`
                    ? t(`audit.${entry.action}`)
                    : entry.action}
                </span>
                <span className="vk-muted text-xs">{new Date(entry.createdAt).toLocaleString()}</span>
              </div>
              <p className="vk-muted mt-1 text-xs">
                {t(`activity.result.${entry.result}`) !== `activity.result.${entry.result}`
                  ? t(`activity.result.${entry.result}`)
                  : entry.result}
              </p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
