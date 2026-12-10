"use client";

// F1-08/F2 — Regeneración de la clave de recuperación (§9): exige la maestra,
// genera una clave nueva y re-envuelve la VDK por esa vía. Con i18n.
import { useState } from "react";
import { fetchVaultBundle, restorePasswordAction, downloadTextFile, ApiError } from "@/lib/client/api";
import { parseEnvelope } from "@/modules/crypto/envelope";
import { rotateRecoveryKey, WrongMasterPasswordError } from "@/modules/crypto/vault-flows";
import { recoveryKeyDownloadText } from "@/modules/crypto/recovery";
import { useI18n } from "@/i18n/provider";

export function RegenerateRecoveryKeyForm() {
  const { t } = useI18n();
  const [masterPassword, setMasterPassword] = useState("");
  const [newKey, setNewKey] = useState<string | null>(null);
  const [message, setMessage] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setMessage(null);
    setBusy(true);
    try {
      const bundle = await fetchVaultBundle();
      const passwordKey = bundle.keys.find((k) => k.keyType === "PASSWORD" && k.status === "ACTIVE");
      if (!passwordKey) throw new Error("sin clave activa");
      const { newWrapped, recoveryKeyFormatted } = await rotateRecoveryKey({
        vaultId: bundle.vault.vaultId,
        masterPassword,
        passwordWrapped: { keyId: passwordKey.keyId, keyType: "PASSWORD", envelope: parseEnvelope(passwordKey.wrapped) },
      });
      await restorePasswordAction("rotate-recovery", newWrapped.envelope);
      setNewKey(recoveryKeyFormatted);
      setMessage({ kind: "ok", text: t("dash.regenOk") });
      setMasterPassword("");
    } catch (err) {
      if (err instanceof WrongMasterPasswordError) {
        setMessage({ kind: "err", text: t("auth.wrongMaster") });
      } else if (err instanceof ApiError && err.status === 401) {
        setMessage({ kind: "err", text: t("errors.sessionExpired") });
      } else {
        setMessage({ kind: "err", text: t("errors.generic") });
      }
    } finally {
      setBusy(false);
    }
  }

  if (newKey !== null) {
    return (
      <div className="flex flex-col gap-3">
        <h3 className="font-semibold">{t("dash.newRecoveryShown")}</h3>
        <code className="vk-panel rounded-lg p-4 text-sm break-all">{newKey}</code>
        <button
          type="button"
          className="vk-btn-primary"
          onClick={() => void downloadTextFile("vaultkeeper-recovery.txt", recoveryKeyDownloadText(newKey, new Date().toISOString()))}
        >
          {t("setup.download")}
        </button>
        <button type="button" className="vk-muted text-left text-sm underline" onClick={() => setNewKey(null)}>
          {t("dash.recoverySaved")}
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="flex flex-col gap-3">
      <h3 className="font-semibold">{t("dash.regenRecovery")}</h3>
      <input
        className="vk-input"
        type="password"
        placeholder={t("auth.masterPassword")}
        autoComplete="current-password"
        required
        value={masterPassword}
        onChange={(e) => setMasterPassword(e.target.value)}
      />
      {message !== null && (
        <p className={`text-sm ${message.kind === "ok" ? "text-[var(--vk-success)]" : "vk-danger"}`}>{message.text}</p>
      )}
      <button className="vk-btn-primary" type="submit" disabled={busy}>
        {busy ? t("dash.rotating") : t("dash.regenRecovery")}
      </button>
      <p className="vk-muted text-xs">{t("dash.regenNote")}</p>
    </form>
  );
}
