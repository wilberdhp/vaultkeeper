"use client";

// F1-07 — Desbloqueo: descarga el bundle, desenvuelve la VDK con la maestra
// en memoria y carga el store. La contraseña NUNCA se envía al servidor.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useVaultStore } from "@/stores/vault-store";
import { fetchVaultBundle, reportVaultEvent, ApiError } from "@/lib/client/api";
import { parseEnvelope } from "@/modules/crypto/envelope";
import { unlockVault, WrongMasterPasswordError } from "@/modules/crypto/vault-flows";

export function UnlockForm() {
  const router = useRouter();
  const unlockStore = useVaultStore((s) => s.unlock);
  const setErrorStore = useVaultStore((s) => s.setError);
  const [masterPassword, setMasterPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const bundle = await fetchVaultBundle();
      const passwordKey = bundle.keys.find((k) => k.keyType === "PASSWORD" && k.status === "ACTIVE");
      const recoveryKey = bundle.keys.find((k) => k.keyType === "RECOVERY" && k.status === "ACTIVE");
      if (!passwordKey) throw new Error("la bóveda no tiene clave activa");
      const result = await unlockVault({
        masterPassword,
        vaultId: bundle.vault.vaultId,
        passwordWrapped: {
          keyId: passwordKey.keyId,
          keyType: "PASSWORD",
          envelope: parseEnvelope(passwordKey.wrapped),
        },
        recoveryWrapped: recoveryKey
          ? { keyId: recoveryKey.keyId, keyType: "RECOVERY", envelope: parseEnvelope(recoveryKey.wrapped) }
          : null,
      });
      reportVaultEvent("VAULT_UNLOCK");
      unlockStore(bundle.vault, result.dataKey);
      router.replace("/dashboard");
    } catch (err) {
      if (err instanceof WrongMasterPasswordError) {
        setError("Contraseña maestra incorrecta.");
      } else if (err instanceof ApiError && err.status === 401) {
        router.replace("/login");
        return;
      } else {
        setError("No se pudo desbloquear la bóveda. Comprueba tu sesión e inténtalo de nuevo.");
      }
      setErrorStore("unlock_failed");
    } finally {
      setBusy(false);
      setMasterPassword("");
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm">
        Contraseña maestra
        <input
          className="vk-input"
          type="password"
          autoComplete="current-password"
          required
          value={masterPassword}
          onChange={(e) => setMasterPassword(e.target.value)}
        />
      </label>
      {error !== null && <p className="vk-danger text-sm">{error}</p>}
      <button className="vk-btn-primary" type="submit" disabled={busy}>
        {busy ? "Desenvolviendo clave (Argon2id)…" : "Desbloquear"}
      </button>
      <p className="vk-muted text-xs">
        Si olvidaste la maestra, puedes entrar con la clave de recuperación (flujo completo en
        Configuración a partir de Fase 6).
      </p>
    </form>
  );
}
