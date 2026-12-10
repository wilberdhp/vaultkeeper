"use client";

// F2-07 — Historial de versiones con diff y restauración.
import { useParams } from "next/navigation";
import { VersionHistory } from "@/components/vault/version-history";
import { MobileNav } from "@/components/layout/sidebar";
import { useI18n } from "@/i18n/provider";

export default function HistoryPage() {
  const { t } = useI18n();
  const params = useParams<{ id: string }>();

  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-5">
      <MobileNav />
      <h1 className="text-2xl font-semibold">{t("history.title")}</h1>
      <VersionHistory itemId={params.id} />
    </div>
  );
}
