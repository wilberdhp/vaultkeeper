"use client";

// Gate de la zona protegida (F2-01): exige bóveda desbloqueada, hidrata el
// store con el bundle descifrado y arma el autolock. El sidebar vive aquí.
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useVaultStore } from "@/stores/vault-store";
import { useAutoLock } from "@/hooks/use-auto-lock";
import { reportVaultEvent } from "@/lib/client/api";
import { Sidebar } from "@/components/layout/sidebar";
import { useI18n } from "@/i18n/provider";

export function VaultGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { t } = useI18n();
  const status = useVaultStore((s) => s.status);
  const meta = useVaultStore((s) => s.meta);
  const hydrated = useVaultStore((s) => s.hydrated);
  const refreshing = useVaultStore((s) => s.refreshing);
  const lock = useVaultStore((s) => s.lock);
  const refresh = useVaultStore((s) => s.refresh);

  useAutoLock(status === "unlocked" ? (meta?.autoLockMinutes ?? 5) : null);

  useEffect(() => {
    if (status === "locked") {
      router.replace("/unlock");
    }
  }, [status, router]);

  useEffect(() => {
    if (status === "unlocked" && !hydrated && !refreshing) {
      void refresh().catch(() => undefined);
    }
  }, [status, hydrated, refreshing, refresh]);

  if (status !== "unlocked") {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="vk-muted text-sm">{t("auth.unlockTitle")}…</p>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <main className="flex-1 px-4 py-6 md:px-6 md:py-8">{children}</main>
    </div>
  );
}

export function LockButton({ className }: { className?: string }) {
  const router = useRouter();
  const lock = useVaultStore((s) => s.lock);
  const { t } = useI18n();
  return (
    <button
      type="button"
      className={`vk-btn-primary ${className ?? ""}`}
      onClick={() => {
        reportVaultEvent("VAULT_LOCK");
        lock();
        router.replace("/unlock");
      }}
    >
      {t("nav.lock")}
    </button>
  );
}
