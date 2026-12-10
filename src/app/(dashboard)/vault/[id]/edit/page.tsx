"use client";

// F2-04 — Edición de registro (re-cifrado completo con nueva salt por campo).
import { useParams } from "next/navigation";
import { ItemForm } from "@/components/vault/item-form";
import { MobileNav } from "@/components/layout/sidebar";
import { useVaultStore } from "@/stores/vault-store";
import { useI18n } from "@/i18n/provider";

export default function EditItemPage() {
  const { t } = useI18n();
  const params = useParams<{ id: string }>();
  const item = useVaultStore((s) => s.items.find((i) => i.id === params.id));

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5">
      <MobileNav />
      <h1 className="text-2xl font-semibold">{t("form.editTitle")}</h1>
      <div className="vk-panel rounded-2xl p-6">
        {item === undefined ? (
          <p className="vk-muted text-sm">{t("common.loading")}</p>
        ) : (
          <ItemForm mode="edit" itemId={params.id} initialType={item.itemType} />
        )}
      </div>
    </div>
  );
}
