"use client";

// F2-06 — Visor seguro: campos sensibles enmascarados hasta revelar; copiar
// con autolimpieza del portapapeles (SEC-11); revelado y copia auditados.
import { useState } from "react";
import Link from "next/link";
import { Eye, EyeOff, Copy, Pencil, History, Trash2 } from "lucide-react";
import { fieldSpecs, passwordFields, type ItemType } from "@/modules/vault/item-payloads";
import { copyWithAutoClear, deleteItem, reportVaultEvent } from "@/lib/client/api";
import { ItemAnalysis } from "@/components/vault/item-analysis";
import { useVaultStore } from "@/stores/vault-store";
import { useI18n } from "@/i18n/provider";

export function ItemViewer({ itemId }: { itemId: string }) {
  const { t } = useI18n();
  const item = useVaultStore((s) => s.items.find((i) => i.id === itemId));
  const meta = useVaultStore((s) => s.meta);
  const categories = useVaultStore((s) => s.categories);
  const folders = useVaultStore((s) => s.folders);
  const tags = useVaultStore((s) => s.tags);
  const projects = useVaultStore((s) => s.projects);
  const refresh = useVaultStore((s) => s.refresh);

  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  if (item === undefined) {
    return <p className="vk-muted text-sm">{t("vault.empty")}</p>;
  }

  const category = categories.find((c) => c.id === item.categoryId);
  const folder = folders.find((f) => f.id === item.folderId);
  // F4-05: proyecto asociado (nombre descifrado en memoria).
  const project = projects.find((p) => p.id === item.projectId);
  const itemTags = tags.filter((tag) => item.tagIds.includes(tag.id));

  function toggleReveal(key: string): void {
    setRevealed((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
        reportVaultEvent("SECRET_REVEALED", { field: key });
      }
      return next;
    });
  }

  async function copyField(key: string, value: string): Promise<void> {
    try {
      await copyWithAutoClear(value, meta?.clipboardSeconds ?? 30);
      setCopiedKey(key);
      reportVaultEvent("SECRET_COPIED", { field: key });
      setTimeout(() => setCopiedKey(null), 3000);
    } catch {
      setError(t("errors.generic"));
    }
  }

  const isStale =
    passwordFields[item.itemType] !== null &&
    item.payload[passwordFields[item.itemType] as string] !== "" &&
    (item.lastPasswordChange ?? item.createdAt).getTime() < Date.now() - 90 * 24 * 60 * 60 * 1000;
  const isExpiring =
    item.expiresAt !== null && item.expiresAt.getTime() < Date.now() + 30 * 24 * 60 * 60 * 1000;

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{item.title}</h1>
          <p className="vk-muted mt-1 text-sm">
            {t(`type.${item.itemType}`)}
            {category !== undefined && ` · ${category.systemKey !== null ? t(`cat.${category.systemKey}`) : category.name}`}
            {folder !== undefined && ` · ${folder.name}`}
            {project !== undefined && ` · ${t("field.project")}: ${project.name}`}
            {" · "}
            {t("field.lastPasswordChange")}:{" "}
            {item.lastPasswordChange !== null
              ? item.lastPasswordChange.toLocaleDateString()
              : t("common.never")}
          </p>
          {item.deleted && <p className="vk-danger mt-1 text-sm">{t("viewer.deletedBadge")}</p>}
          {isStale && <p className="mt-1 text-sm text-[var(--vk-warning)]">{t("vault.staleBadge")}</p>}
          {isExpiring && <p className="mt-1 text-sm text-[var(--vk-warning)]">{t("vault.expirySoon")}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`/vault/${item.id}/edit`} className="vk-btn-primary inline-flex items-center gap-1 text-sm">
            <Pencil size={14} /> {t("common.edit")}
          </Link>
          <Link href={`/vault/${item.id}/history`} className="vk-btn-primary inline-flex items-center gap-1 text-sm">
            <History size={14} /> {t("viewer.history")}
          </Link>
          {!item.deleted && (
            <button
              type="button"
              className="vk-btn-primary inline-flex items-center gap-1 text-sm"
              onClick={() => {
                void (async () => {
                  if (window.confirm(t("vault.deleteConfirm"))) {
                    await deleteItem(item.id);
                    await refresh();
                  }
                })();
              }}
            >
              <Trash2 size={14} /> {t("common.delete")}
            </button>
          )}
        </div>
      </header>

      {itemTags.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {itemTags.map((tag) => (
            <span key={tag.id} className="vk-muted rounded-full bg-[var(--vk-surface)] px-3 py-1 text-xs">
              {tag.name}
            </span>
          ))}
        </div>
      )}

      <div className="flex flex-col gap-3">
        {fieldSpecs[item.itemType as ItemType].map((spec) => {
          const raw = String(item.payload[spec.key] ?? "");
          if (raw === "") return null;
          // Los selects §9 se muestran traducidos (env.PROD → Producción…).
          const value = spec.type === "select" ? t(`env.${raw}`) : raw;
          const isSensitive = spec.sensitive;
          const shown = !isSensitive || revealed.has(spec.key);
          const isLong = value.length > 80;
          return (
            <div key={spec.key} className="vk-panel rounded-xl p-4">
              <p className="vk-muted text-xs">{t(`field.${spec.key}`)}</p>
              <div className="mt-1 flex items-start justify-between gap-3">
                <p className={`min-w-0 break-all ${isLong ? "font-mono text-xs" : "text-sm"}`}>
                  {!shown ? "•".repeat(Math.min(value.length, 24)) : value}
                </p>
                <div className="flex shrink-0 gap-2">
                  {isSensitive && (
                    <button
                      type="button"
                      aria-label={shown ? t("common.hide") : t("common.reveal")}
                      onClick={() => toggleReveal(spec.key)}
                      className="vk-muted rounded p-1 hover:bg-[var(--vk-surface)]"
                    >
                      {shown ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label={t("common.copy")}
                    onClick={() => void copyField(spec.key, value)}
                    className="vk-muted rounded p-1 hover:bg-[var(--vk-surface)]"
                  >
                    <Copy size={16} />
                  </button>
                </div>
              </div>
              {copiedKey === spec.key && (
                <p className="mt-2 text-xs text-[var(--vk-success)]">
                  {t("common.copied", { seconds: meta?.clipboardSeconds ?? 30 })}
                </p>
              )}
            </div>
          );
        })}
      </div>

      {error !== null && <p className="vk-danger text-sm">{error}</p>}
      <ItemAnalysis itemId={item.id} />
      <p className="vk-muted text-xs">{t("viewer.revealAudit")}</p>
    </div>
  );
}
