"use client";

// F2-04 — Creación de registro (tipo opcional por query param ?type=).
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { ItemForm } from "@/components/vault/item-form";
import { MobileNav } from "@/components/layout/sidebar";
import { ITEM_TYPES, type ItemType } from "@/modules/vault/item-payloads";
import { useI18n } from "@/i18n/provider";

function NewItemInner() {
  const { t } = useI18n();
  const params = useSearchParams();
  const typeParam = params.get("type");
  const initialType = typeParam !== null && ITEM_TYPES.includes(typeParam as ItemType)
    ? (typeParam as ItemType)
    : undefined;

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5">
      <MobileNav />
      <h1 className="text-2xl font-semibold">{t("form.newTitle")}</h1>
      <div className="vk-panel rounded-2xl p-6">
        <ItemForm mode="create" initialType={initialType} />
      </div>
    </div>
  );
}

export default function NewItemPage() {
  return (
    <Suspense fallback={<p className="vk-muted text-sm">…</p>}>
      <NewItemInner />
    </Suspense>
  );
}
