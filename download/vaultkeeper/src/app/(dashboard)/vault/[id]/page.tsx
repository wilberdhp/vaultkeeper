"use client";

// F2-06 — Detalle del registro con visor seguro.
import { useParams } from "next/navigation";
import { ItemViewer } from "@/components/vault/item-viewer";
import { MobileNav } from "@/components/layout/sidebar";
import { useI18n } from "@/i18n/provider";

export default function ItemPage() {
  const { t } = useI18n();
  const params = useParams<{ id: string }>();

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5">
      <MobileNav />
      <ItemViewer itemId={params.id} />
      <p className="vk-muted text-sm">{t("viewer.revealAudit")}</p>
    </div>
  );
}
