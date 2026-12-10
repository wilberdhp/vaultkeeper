"use client";

// F6-01/F6-06 — Seguridad de la cuenta: rotación de maestra (re-envoltura de
// la misma VDK), regeneración de la clave de recuperación (muestra una vez)
// y MFA TOTP (setup con QR + verificación + desactivación con código).
import { useState } from "react";
import { rotateMasterPassword, rotateRecoveryKey, WrongMasterPasswordError } from "@/modules/crypto/vault-flows";
import { parseWrappedKey, serializeWrappedKey } from "@/modules/crypto/keys";
import { ApiError, fetchTotpStatus, totpSetup, totpVerify, totpDisable, reportVaultEvent, restorePasswordAction } from "@/lib/client/api";
import { validateMasterPasswordStrength } from "@/lib/validations/vault";
import { useVaultStore } from "@/stores/vault-store";
import { useI18n } from "@/i18n/provider";

// F7-05 — QRCode se carga bajo demanda: solo al iniciar el flujo TOTP (el
// first-load de /settings no incluye la librería hasta que se necesita).
const loadQrcode = async (): Promise<typeof import("qrcode")> => await import("qrcode");

export function SecuritySettings() {
  const { t } = useI18n();
  const meta = useVaultStore((s) => s.meta);
  const keys = useVaultStore((s) => s.keys);
  const refresh = useVaultStore((s) => s.refresh);

  // Maestra
  const [currentMaster, setCurrentMaster] = useState("");
  const [newMaster, setNewMaster] = useState("");
  const [newMaster2, setNewMaster2] = useState("");
  const [masterMsg, setMasterMsg] = useState<string | null>(null);
  const [masterErr, setMasterErr] = useState<string | null>(null);

  // Recuperación
  const [recoveryMaster, setRecoveryMaster] = useState("");
  const [recoveryKeyShown, setRecoveryKeyShown] = useState<string | null>(null);
  const [recoveryErr, setRecoveryErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // TOTP
  const [totpState, setTotpState] = useState<"unknown" | "off" | "qr" | "on">("unknown");
  const [totpSecret, setTotpSecret] = useState("");
  const [totpUri, setTotpUri] = useState("");
  const [totpQr, setTotpQr] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState("");
  const [totpErr, setTotpErr] = useState<string | null>(null);

  const passwordKey = keys.find((k) => k.keyType === "PASSWORD" && k.status === "ACTIVE");

  function showTotpError(code: string): void {
    setTotpErr(code === "INVALID_TOTP" ? t("settings.totpBadCode") : t("errors.generic"));
  }

  function totpErrorCode(error: unknown): string {
    return error instanceof ApiError && error.code === "INVALID_TOTP" ? "INVALID_TOTP" : "REQUEST_FAILED";
  }

  async function loadTotpStatus(): Promise<void> {
    try {
      const { configured } = await fetchTotpStatus();
      setTotpState(configured ? "on" : "off");
    } catch {
      setTotpState("off");
    }
  }

  async function handleRotateMaster(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setMasterErr(null);
    setMasterMsg(null);
    if (meta === null || passwordKey === undefined) return;
    if (newMaster !== newMaster2) {
      setMasterErr(t("settings.mastersMismatch"));
      return;
    }
    if (!validateMasterPasswordStrength(newMaster)) {
      setMasterErr(t("analyzer.err.weakMaster"));
      return;
    }
    setBusy(true);
    try {
      const wrapped = parseWrappedKey(passwordKey.wrapped, passwordKey.keyId, passwordKey.keyType);
      const { newWrapped } = await rotateMasterPassword({
        vaultId: meta.vaultId,
        currentMasterPassword: currentMaster,
        newMasterPassword: newMaster,
        passwordWrapped: wrapped,
      });
      await restorePasswordAction("rotate-password", serializeWrappedKey(newWrapped));
      await refresh();
      setCurrentMaster("");
      setNewMaster("");
      setNewMaster2("");
      setMasterMsg(t("settings.masterRotated"));
    } catch (error) {
      setMasterErr(error instanceof WrongMasterPasswordError ? t("settings.wrongMaster") : t("errors.generic"));
    } finally {
      setBusy(false);
    }
  }

  async function handleRotateRecovery(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setRecoveryErr(null);
    if (meta === null || passwordKey === undefined) return;
    setBusy(true);
    try {
      const wrapped = parseWrappedKey(passwordKey.wrapped, passwordKey.keyId, passwordKey.keyType);
      const { newWrapped, recoveryKeyFormatted } = await rotateRecoveryKey({
        vaultId: meta.vaultId,
        masterPassword: recoveryMaster,
        passwordWrapped: wrapped,
      });
      await restorePasswordAction("rotate-recovery", serializeWrappedKey(newWrapped));
      await refresh();
      setRecoveryMaster("");
      setRecoveryKeyShown(recoveryKeyFormatted);
    } catch (error) {
      setRecoveryErr(error instanceof WrongMasterPasswordError ? t("settings.wrongMaster") : t("errors.generic"));
    } finally {
      setBusy(false);
    }
  }

  async function handleTotpSetup(): Promise<void> {
    setTotpErr(null);
    setBusy(true);
    try {
      const { secret, otpauthUri } = await totpSetup();
      setTotpSecret(secret);
      setTotpUri(otpauthUri);
      const QRCode = await loadQrcode();
      setTotpQr(await QRCode.toDataURL(otpauthUri, { width: 192, margin: 1 }));
      setTotpState("qr");
    } catch {
      setTotpErr(t("errors.generic"));
    } finally {
      setBusy(false);
    }
  }

  async function handleTotpVerify(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setTotpErr(null);
    setBusy(true);
    try {
      await totpVerify(totpCode);
      setTotpCode("");
      setTotpSecret("");
      setTotpUri("");
      setTotpQr(null);
      setTotpState("on");
      reportVaultEvent("SETTINGS_CHANGE", { field: "totp" });
    } catch (error) {
      showTotpError(totpErrorCode(error));
    } finally {
      setBusy(false);
    }
  }

  async function handleTotpDisable(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setTotpErr(null);
    setBusy(true);
    try {
      await totpDisable(totpCode);
      setTotpCode("");
      setTotpState("off");
      reportVaultEvent("SETTINGS_CHANGE", { field: "totp" });
    } catch (error) {
      showTotpError(totpErrorCode(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      {/* Maestra */}
      <section className="rounded-xl bg-[var(--vk-surface)] p-4">
        <h3 className="text-sm font-semibold">{t("settings.masterTitle")}</h3>
        <form onSubmit={(event) => void handleRotateMaster(event)} className="mt-2 flex flex-col gap-2">
          <input className="vk-input text-sm" type="password" placeholder={t("settings.currentMaster")} value={currentMaster} onChange={(e) => setCurrentMaster(e.target.value)} required />
          <div className="grid gap-2 md:grid-cols-2">
            <input className="vk-input text-sm" type="password" placeholder={t("settings.newMaster")} value={newMaster} onChange={(e) => setNewMaster(e.target.value)} required />
            <input className="vk-input text-sm" type="password" placeholder={t("settings.newMaster2")} value={newMaster2} onChange={(e) => setNewMaster2(e.target.value)} required />
          </div>
          {masterMsg !== null && <p className="text-sm text-[var(--vk-success)]">{masterMsg}</p>}
          {masterErr !== null && <p className="vk-danger text-sm">{masterErr}</p>}
          <button type="submit" className="vk-btn-primary text-sm self-start" disabled={busy}>
            {t("settings.masterRotate")}
          </button>
        </form>
      </section>

      {/* Recuperación */}
      <section className="rounded-xl bg-[var(--vk-surface)] p-4">
        <h3 className="text-sm font-semibold">{t("settings.recoveryTitle")}</h3>
        <p className="vk-muted mt-1 text-xs">{t("settings.recoveryNote")}</p>
        {recoveryKeyShown !== null ? (
          <div className="mt-2 rounded bg-[var(--vk-panel)] p-3">
            <p className="font-mono text-sm break-all">{recoveryKeyShown}</p>
            <p className="vk-muted mt-1 text-xs">{t("settings.recoveryShownOnce")}</p>
            <button type="button" className="vk-btn-ghost text-xs mt-2" onClick={() => setRecoveryKeyShown(null)}>
              {t("settings.recoverySaved")}
            </button>
          </div>
        ) : (
          <form onSubmit={(event) => void handleRotateRecovery(event)} className="mt-2 flex flex-col gap-2">
            <input className="vk-input text-sm" type="password" placeholder={t("settings.currentMaster")} value={recoveryMaster} onChange={(e) => setRecoveryMaster(e.target.value)} required />
            {recoveryErr !== null && <p className="vk-danger text-sm">{recoveryErr}</p>}
            <button type="submit" className="vk-btn-ghost text-sm self-start text-[var(--vk-warning)]" disabled={busy}>
              {t("settings.recoveryRotate")}
            </button>
          </form>
        )}
      </section>

      {/* TOTP */}
      <section className="rounded-xl bg-[var(--vk-surface)] p-4">
        <h3 className="text-sm font-semibold">{t("settings.totpTitle")}</h3>
        {totpState === "unknown" && (
          <button type="button" className="vk-btn-ghost text-sm mt-2" onClick={() => void loadTotpStatus()}>
            {t("common.load")}
          </button>
        )}
        {totpState === "off" && (
          <div className="mt-2">
            <p className="vk-muted text-xs">{t("settings.totpOff")}</p>
            <button type="button" className="vk-btn-primary text-sm mt-2" onClick={() => void handleTotpSetup()} disabled={busy}>
              {t("settings.totpStart")}
            </button>
          </div>
        )}
        {totpState === "qr" && (
          <form onSubmit={(event) => void handleTotpVerify(event)} className="mt-2 flex flex-col gap-2">
            {totpQr !== null && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={totpQr} alt={t("settings.totpQrAlt")} width={192} height={192} className="rounded" />
            )}
            <p className="vk-muted break-all text-xs font-mono">{totpSecret}</p>
            <p className="vk-muted break-all text-xs">{totpUri}</p>
            <p className="vk-muted text-xs">{t("settings.totpUriNote")}</p>
            <input className="vk-input max-w-40 font-mono text-sm" inputMode="numeric" maxLength={6} placeholder="123456" value={totpCode} onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ""))} required />
            {totpErr !== null && <p className="vk-danger text-sm">{totpErr}</p>}
            <button type="submit" className="vk-btn-primary text-sm self-start" disabled={busy}>
              {t("settings.totpConfirm")}
            </button>
          </form>
        )}
        {totpState === "on" && (
          <form onSubmit={(event) => void handleTotpDisable(event)} className="mt-2 flex flex-col gap-2">
            <p className="text-sm text-[var(--vk-success)]">{t("settings.totpOn")}</p>
            <input className="vk-input max-w-40 font-mono text-sm" inputMode="numeric" maxLength={6} placeholder="123456" value={totpCode} onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ""))} required />
            {totpErr !== null && <p className="vk-danger text-sm">{totpErr}</p>}
            <button type="submit" className="vk-btn-ghost text-sm self-start text-[var(--vk-danger)]" disabled={busy}>
              {t("settings.totpDisable")}
            </button>
          </form>
        )}
      </section>
    </div>
  );
}
