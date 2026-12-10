"use client";

// F2/F6-03 — Actividad: listado de auditoría con filtros por fecha/acción/
// tipo y verificación de la cadena de hashes (detecta manipulación).
import { useCallback, useEffect, useState } from "react";
import { MobileNav } from "@/components/layout/sidebar";
import { fetchAudit, verifyAuditChainRequest } from "@/lib/client/api";
import { useI18n } from "@/i18n/provider";
import type { AuditEntryDto } from "@/types/vault";

interface ChainResult {
  valid: boolean;
  total: number;
  brokenAtIndex: number | null;
}

const AUDIT_ACTIONS = [
  "LOGIN_SUCCESS",
  "LOGIN_FAILURE",
  "LOCKOUT",
  "DEVICE_NEW",
  "ITEM_CREATE",
  "ITEM_UPDATE",
  "ITEM_DELETE",
  "SECRET_REVEALED",
  "SECRET_COPIED",
  "ENV_IMPORT",
  "ENV_EXPORT",
  "PROJECT_CREATE",
  "PROJECT_UPDATE",
  "PROJECT_DELETE",
  "ENV_CREATE",
  "ENV_DELETE",
  "ENVVAR_CREATE",
  "ENVVAR_UPDATE",
  "ENVVAR_DELETE",
  "ENVVAR_RESTORE",
  "VAULT_EXPORT",
  "VAULT_IMPORT",
  "BACKUP_CREATE",
  "BACKUP_RESTORE",
  "SETTINGS_CHANGE",
  "SESSION_REVOKE",
  "KEY_ROTATE",
  "BREACH_CHECK",
] as const;

export default function ActivityPage() {
  const { t } = useI18n();
  const [entries, setEntries] = useState<AuditEntryDto[] | null>(null);
  const [chain, setChain] = useState<ChainResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [action, setAction] = useState("");
  const [targetType, setTargetType] = useState("");

  const load = useCallback(async (): Promise<void> => {
    try {
      const response = await fetchAudit({
        ...(from !== "" ? { from: new Date(`${from}T00:00:00Z`).toISOString() } : {}),
        ...(to !== "" ? { to: new Date(`${to}T23:59:59Z`).toISOString() } : {}),
        ...(action !== "" ? { action } : {}),
        ...(targetType !== "" ? { targetType } : {}),
        limit: 100,
      });
      setEntries(response.entries);
    } catch {
      setEntries([]);
    }
  }, [from, to, action, targetType]);

  useEffect(() => {
    void load();
  }, [load]);

  async function verify(): Promise<void> {
    setBusy(true);
    try {
      setChain(await verifyAuditChainRequest());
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

      {/* F6-03 — Filtros */}
      <div className="flex flex-wrap items-center gap-2">
        <input className="vk-input max-w-40 text-sm" type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label={t("activity.from")} />
        <input className="vk-input max-w-40 text-sm" type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label={t("activity.to")} />
        <select className="vk-input max-w-52 text-sm" value={action} onChange={(e) => setAction(e.target.value)}>
          <option value="">{t("activity.allActions")}</option>
          {AUDIT_ACTIONS.map((entry) => (
            <option key={entry} value={entry}>
              {t(`audit.${entry}`) !== `audit.${entry}` ? t(`audit.${entry}`) : entry}
            </option>
          ))}
        </select>
        <input className="vk-input max-w-40 text-sm" placeholder={t("activity.targetType")} value={targetType} onChange={(e) => setTargetType(e.target.value)} />
        <button type="button" className="vk-btn-ghost text-sm" onClick={() => { setFrom(""); setTo(""); setAction(""); setTargetType(""); }}>
          {t("activity.clearFilters")}
        </button>
      </div>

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
