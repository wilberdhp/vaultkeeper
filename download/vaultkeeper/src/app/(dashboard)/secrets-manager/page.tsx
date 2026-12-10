"use client";

// F4-03/F4-04 — Secrets Manager: vista especializada para los secretos
// técnicos (API keys, tokens, credenciales técnicas, SSH y notas) con los
// campos §9 (proveedor, entorno, proyecto), búsqueda y filtros locales, y
// estados de expiración/rotación. Todo se calcula en el cliente desde el
// bundle descifrado; el servidor nunca ve estos valores.
import { useMemo, useState } from "react";
import Link from "next/link";
import { MobileNav } from "@/components/layout/sidebar";
import { ITEM_TYPES, ENVIRONMENTS, type ItemType } from "@/modules/vault/item-payloads";
import { collectAlerts, expiryState, rotationState, type ExpiryState, type RotationState } from "@/modules/security/alerts";
import { useVaultStore } from "@/stores/vault-store";
import { useI18n } from "@/i18n/provider";

const TECH_TYPES: readonly ItemType[] = ITEM_TYPES.filter((type) => type !== "CREDENTIAL");

type StatusFilter = "all" | "expired" | "expiringSoon" | "overdue";

interface Row {
  id: string;
  title: string;
  itemType: ItemType;
  provider: string;
  environment: string;
  projectId: string | null;
  expiry: ExpiryState;
  expiryDate: string;
  rotation: RotationState;
}

export default function SecretsManagerPage() {
  const { t } = useI18n();
  const items = useVaultStore((s) => s.items);
  const projects = useVaultStore((s) => s.projects);

  const [query, setQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [envFilter, setEnvFilter] = useState<string>("all");
  const [projectFilter, setProjectFilter] = useState<string>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  const now = Date.now();

  const rows = useMemo<Row[]>(
    () =>
      items
        .filter((i) => !i.deleted && TECH_TYPES.includes(i.itemType))
        .map((item) => ({
          id: item.id,
          title: item.title,
          itemType: item.itemType,
          provider: String(item.payload.provider ?? ""),
          environment: String(item.payload.environment ?? ""),
          projectId: item.projectId,
          expiry: expiryState(item.expiresAt, now),
          expiryDate: item.expiresAt !== null ? item.expiresAt.toISOString().slice(0, 10) : "",
          rotation: rotationState(item.lastPasswordChange, now),
        }))
        .sort((a, b) => a.title.localeCompare(b.title)),
    [items, now],
  );

  const filtered = useMemo(
    () =>
      rows.filter((row) => {
        if (typeFilter !== "all" && row.itemType !== typeFilter) return false;
        if (envFilter !== "all" && row.environment !== envFilter) return false;
        if (projectFilter !== "all" && row.projectId !== projectFilter) return false;
        if (statusFilter === "expired" && row.expiry !== "expired") return false;
        if (statusFilter === "expiringSoon" && row.expiry !== "soon") return false;
        if (statusFilter === "overdue" && row.rotation !== "overdue") return false;
        if (query.trim() !== "") {
          const haystack = `${row.title} ${row.provider}`.toLowerCase();
          if (!haystack.includes(query.trim().toLowerCase())) return false;
        }
        return true;
      }),
    [rows, typeFilter, envFilter, projectFilter, statusFilter, query],
  );

  const alerts = useMemo(() => collectAlerts(items, now), [items, now]);

  function statusChip(row: Row): { label: string; className: string } | null {
    if (row.expiry === "expired") return { label: t("sec.status.expired"), className: "text-[var(--vk-danger)]" };
    if (row.expiry === "soon") return { label: t("sec.status.expiringSoon"), className: "text-[var(--vk-warning)]" };
    if (row.rotation === "overdue") return { label: t("sec.status.overdue"), className: "text-[var(--vk-warning)]" };
    return null;
  }

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-6">
      <MobileNav />
      <header>
        <h1 className="text-2xl font-semibold">{t("secrets.title")}</h1>
        <p className="vk-muted mt-1 text-sm">{t("secrets.note")}</p>
      </header>

      <section className="vk-panel rounded-2xl p-4">
        <div className="grid gap-2 md:grid-cols-2">
          <input className="vk-input" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("secrets.search")} />
          <select className="vk-input" value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)}>
            <option value="all">{t("secrets.allTypes")}</option>
            {TECH_TYPES.map((type) => (
              <option key={type} value={type}>
                {t(`type.${type}`)}
              </option>
            ))}
          </select>
          <select className="vk-input" value={envFilter} onChange={(e) => setEnvFilter(e.target.value)}>
            <option value="all">{t("secrets.allEnvironments")}</option>
            {ENVIRONMENTS.map((env) => (
              <option key={env} value={env}>
                {t(`env.${env}`)}
              </option>
            ))}
          </select>
          <select className="vk-input" value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)}>
            <option value="all">{t("secrets.allProjects")}</option>
            {projects.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
          <select className="vk-input" value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}>
            <option value="all">{t("secrets.allStatuses")}</option>
            <option value="expired">{t("sec.status.expired")}</option>
            <option value="expiringSoon">{t("sec.status.expiringSoon")}</option>
            <option value="overdue">{t("sec.status.overdue")}</option>
          </select>
          <Link href="/vault/new" className="vk-btn-primary inline-flex items-center justify-center text-sm">
            {t("secrets.newSecret")}
          </Link>
        </div>
      </section>

      <p className="vk-muted text-sm">
        {t("secrets.summary", {
          total: String(rows.length),
          expired: String(alerts.expired.length),
          soon: String(alerts.expiringSoon.length),
          overdue: String(alerts.rotationOverdue.length),
        })}
      </p>

      {filtered.length === 0 ? (
        <p className="vk-muted text-sm">{t("secrets.empty")}</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {filtered.map((row) => {
            const chip = statusChip(row);
            const project = projects.find((p) => p.id === row.projectId);
            return (
              <li key={row.id} className="vk-panel rounded-xl p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate font-medium">
                      <Link href={`/vault/${row.id}`} className="hover:underline">
                        {row.title}
                      </Link>
                    </p>
                    <p className="vk-muted mt-1 text-xs">
                      {t(`type.${row.itemType}`)}
                      {row.provider !== "" && ` · ${t("field.provider")}: ${row.provider}`}
                      {row.environment !== "" && ` · ${t(`env.${row.environment}`)}`}
                      {project !== undefined && ` · ${t("field.project")}: ${project.name}`}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3 text-xs">
                    {chip !== null && <span className={chip.className}>{chip.label}</span>}
                    <Link href={`/vault/${row.id}`} className="vk-muted hover:underline">
                      {t("common.open")}
                    </Link>
                    <Link href={`/vault/${row.id}/edit`} className="vk-muted hover:underline">
                      {t("common.edit")}
                    </Link>
                    <Link href={`/vault/${row.id}/history`} className="vk-muted hover:underline">
                      {t("common.history")}
                    </Link>
                  </div>
                </div>
                {row.expiryDate !== "" && (
                  <p className="vk-muted mt-1 text-xs">
                    {t("field.expiresAt")}: {row.expiryDate}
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
