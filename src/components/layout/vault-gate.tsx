"use client";

// Gate de la zona protegida: exige bóveda desbloqueada y arma el autolock.
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useVaultStore } from "@/stores/vault-store";
import { useAutoLock } from "@/hooks/use-auto-lock";
import { reportVaultEvent } from "@/lib/client/api";

export function VaultGate({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const status = useVaultStore((s) => s.status);
  const meta = useVaultStore((s) => s.meta);
  const lock = useVaultStore((s) => s.lock);

  useAutoLock(status === "unlocked" ? (meta?.autoLockMinutes ?? 5) : null);

  useEffect(() => {
    if (status === "locked" || status === "error") {
      router.replace("/unlock");
    }
  }, [status, router]);

  if (status !== "unlocked") {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="vk-muted text-sm">Bóveda bloqueada. Redirigiendo al desbloqueo…</p>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen">
      <aside className="vk-panel hidden w-60 flex-col p-4 md:flex">
        <p className="text-lg font-semibold">VaultKeeper</p>
        <p className="vk-muted mt-1 text-xs">Fase 1 — fundamentos</p>
        <nav className="mt-8 flex flex-col gap-1 text-sm">
          <span className="rounded-md bg-[var(--vk-surface)] px-3 py-2">Dashboard</span>
          {["Mi Bóveda", "Generador", "Analizador", "Secrets Manager", "Centro de Seguridad", "Actividad", "Configuración"].map(
            (label) => (
              <span key={label} className="vk-muted rounded-md px-3 py-2" title="Disponible en fases posteriores">
                {label}
              </span>
            ),
          )}
        </nav>
        <button
          type="button"
          className="vk-btn-primary mt-auto text-left"
          onClick={() => {
            reportVaultEvent("VAULT_LOCK");
            lock();
            router.replace("/unlock");
          }}
        >
          Bloquear bóveda
        </button>
      </aside>
      <main className="flex-1 px-6 py-8">{children}</main>
    </div>
  );
}
