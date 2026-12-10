"use client";

// F1-07/F2 — Desbloqueo: descarga el bundle, desenvuelve la VDK con la maestra
// en memoria y carga el store (con i18n). La contraseña NUNCA se envía al servidor.
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useVaultStore } from "@/stores/vault-store";
import { fetchVaultBundle, reportVaultEvent, ApiError } from "@/lib/client/api";
import { parseEnvelope } from "@/modules/crypto/envelope";
import { unlockVault, WrongMasterPasswordError } from "@/modules/crypto/vault-flows";
import { useI18n } from "@/i18n/provider";

export function UnlockForm() {
  const router = useRouter();
  const { t } = useI18n();
  const unlockStore = useVaultStore((s) => s.unlock);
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
      unlockStore(bundle.vault, result.dataKey, result.keyId);
      router.replace("/dashboard");
    } catch (err) {
      if (err instanceof WrongMasterPasswordError) {
        setError(t("auth.wrongMaster"));
      } else if (err instanceof ApiError && err.status === 401) {
        router.replace("/login");
        return;
      } else {
        setError(t("auth.unlockGenericError"));
      }
    } finally {
      setBusy(false);
      setMasterPassword("");
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm">
        {t("auth.masterPassword")}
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
        {busy ? t("auth.unlocking") : t("auth.unlockSubmit")}
      </button>
      <p className="vk-muted text-xs">{t("auth.recoveryHint")}</p>
    </form>
  );
}
