"use client";

// F1-08/F2 — Cambio de contraseña maestra (re-envuelve la misma VDK; los datos
// no se re-cifran). CRYPTOGRAPHY.md §8. Ahora con i18n y helper de API.
import { useState } from "react";
import { fetchVaultBundle, restorePasswordAction, ApiError } from "@/lib/client/api";
import { parseEnvelope } from "@/modules/crypto/envelope";
import { rotateMasterPassword, WrongMasterPasswordError } from "@/modules/crypto/vault-flows";
import { validateMasterPasswordStrength } from "@/lib/validations/vault";
import { useI18n } from "@/i18n/provider";

export function ChangeMasterPasswordForm() {
  const { t } = useI18n();
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [message, setMessage] = useState<{ kind: "ok" | "err"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  async function handleSubmit(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setMessage(null);
    if (!validateMasterPasswordStrength(next)) {
      setMessage({ kind: "err", text: t("setup.policyFail") });
      return;
    }
    setBusy(true);
    try {
      const bundle = await fetchVaultBundle();
      const passwordKey = bundle.keys.find((k) => k.keyType === "PASSWORD" && k.status === "ACTIVE");
      if (!passwordKey) throw new Error("sin clave activa");
      const { newWrapped } = await rotateMasterPassword({
        vaultId: bundle.vault.vaultId,
        currentMasterPassword: current,
        newMasterPassword: next,
        passwordWrapped: { keyId: passwordKey.keyId, keyType: "PASSWORD", envelope: parseEnvelope(passwordKey.wrapped) },
      });
      await restorePasswordAction("rotate-password", newWrapped.envelope);
      setMessage({ kind: "ok", text: t("dash.rotateOk") });
      setCurrent("");
      setNext("");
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

  return (
    <form onSubmit={(event) => void handleSubmit(event)} className="flex flex-col gap-3">
      <h3 className="font-semibold">{t("dash.changeMaster")}</h3>
      <input
        className="vk-input"
        type="password"
        placeholder={t("dash.masterCurrent")}
        autoComplete="current-password"
        required
        value={current}
        onChange={(e) => setCurrent(e.target.value)}
      />
      <input
        className="vk-input"
        type="password"
        placeholder={t("dash.masterNew")}
        autoComplete="new-password"
        required
        value={next}
        onChange={(e) => setNext(e.target.value)}
      />
      {message !== null && (
        <p className={`text-sm ${message.kind === "ok" ? "text-[var(--vk-success)]" : "vk-danger"}`}>{message.text}</p>
      )}
      <button className="vk-btn-primary" type="submit" disabled={busy}>
        {busy ? t("dash.rotating") : t("dash.rotateSubmit")}
      </button>
    </form>
  );
}
