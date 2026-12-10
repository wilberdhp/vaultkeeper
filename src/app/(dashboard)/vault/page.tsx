"use client";

// F2-05/10 — Mi Bóveda: listado con filtros/búsqueda local, papelera y gestor
// de categorías/carpetas.
import { useState } from "react";
import Link from "next/link";
import { ItemList } from "@/components/vault/item-list";
import { CollectionsManager } from "@/components/vault/collections-manager";
import { useVaultStore } from "@/stores/vault-store";
import { useI18n } from "@/i18n/provider";

export default function VaultPage() {
  const { t } = useI18n();
  const hydrated = useVaultStore((s) => s.hydrated);
  const corruptCount = useVaultStore((s) => s.corruptCount);
  const [showTrash, setShowTrash] = useState(false);
  const [showCollections, setShowCollections] = useState(false);

  return (
    <div className="mx-auto flex max-w-4xl flex-col gap-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">{t("vault.title")}</h1>
          {showTrash && <p className="vk-muted mt-1 text-xs">{t("vault.trashInfo")}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            className="vk-btn-primary text-sm"
            onClick={() => setShowTrash((prev) => !prev)}
          >
            {showTrash ? t("vault.filter.all") : t("vault.filter.trash")}
          </button>
          <button
            type="button"
            className="vk-btn-primary text-sm"
            onClick={() => setShowCollections((prev) => !prev)}
          >
            {t("vault.manageCollections")}
          </button>
          <Link href="/vault/new" className="vk-btn-primary inline-flex items-center text-sm">
            + {t("vault.newItem")}
          </Link>
        </div>
      </header>

      {corruptCount > 0 && (
        <p className="vk-danger text-sm">{t("vault.corruptWarning", { count: corruptCount })}</p>
      )}

      {showCollections && <CollectionsManager />}

      {hydrated ? (
        <ItemList trash={showTrash} />
      ) : (
        <p className="vk-muted text-sm">{t("common.loading")}</p>
      )}
    </div>
  );
}
