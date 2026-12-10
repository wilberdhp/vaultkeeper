"use client";

// F6-01/F6-02/F6-07 — Configuración: cuenta (email y contraseña de login vía
// better-auth), preferencias de bóveda (autolock/portapapeles, aplican al
// momento), personalización (tema/idioma/notificaciones), dispositivos y
// sesiones activas (revocación inmediata), seguridad (maestra/recuperación/
// TOTP) y export/import + backups.
import { useEffect, useState } from "react";
import { MobileNav } from "@/components/layout/sidebar";
import { SecuritySettings } from "@/components/settings/security-settings";
import { BackupSettings } from "@/components/settings/backup-settings";
import { authClient } from "@/lib/auth-client";
import {
  deleteDevice,
  fetchDevices,
  patchDevice,
  patchVaultSettings,
  reportVaultEvent,
  type DeviceDto,
} from "@/lib/client/api";
import { usePreferencesStore } from "@/stores/preferences-store";
import { useVaultStore } from "@/stores/vault-store";
import { useI18n } from "@/i18n/provider";

interface SessionEntry {
  id: string;
  createdAt: string;
  userAgent: string | null;
  ipAddress: string | null;
  isCurrent: boolean;
}

export default function SettingsPage() {
  const { t, locale, setLocale } = useI18n();
  const { data: sessionData } = authClient.useSession();
  const meta = useVaultStore((s) => s.meta);
  const refresh = useVaultStore((s) => s.refresh);
  const preferences = usePreferencesStore();

  // Cuenta
  const [newEmail, setNewEmail] = useState("");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [accountMsg, setAccountMsg] = useState<string | null>(null);
  const [accountErr, setAccountErr] = useState<string | null>(null);

  // Bóveda
  const [autoLock, setAutoLock] = useState("");
  const [clipboard, setClipboard] = useState("");
  const [vaultMsg, setVaultMsg] = useState<string | null>(null);

  // Dispositivos y sesiones
  const [devices, setDevices] = useState<DeviceDto[]>([]);
  const [sessions, setSessions] = useState<SessionEntry[]>([]);

  useEffect(() => {
    if (meta !== null && autoLock === "") setAutoLock(String(meta.autoLockMinutes));
    if (meta !== null && clipboard === "") setClipboard(String(meta.clipboardSeconds));
  }, [meta, autoLock, clipboard]);

  useEffect(() => {
    void preferences.hydrate();
    void fetchDevices()
      .then((response) => setDevices(response.devices))
      .catch(() => setDevices([]));
    void authClient
      .listSessions()
      .then((result) => {
        const list = result.data ?? [];
        const currentToken = sessionData?.session?.token ?? "";
        setSessions(
          list.map((entry) => ({
            id: entry.token,
            createdAt: new Date(entry.createdAt).toISOString(),
            userAgent: entry.userAgent ?? null,
            ipAddress: entry.ipAddress ?? null,
            isCurrent: entry.token === currentToken,
          })),
        );
      })
      .catch(() => setSessions([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function saveVaultPrefs(): Promise<void> {
    const minutes = Number(autoLock);
    const seconds = Number(clipboard);
    if (!Number.isFinite(minutes) || !Number.isFinite(seconds)) return;
    try {
      await patchVaultSettings({ autoLockMinutes: minutes, clipboardSeconds: seconds });
      reportVaultEvent("SETTINGS_CHANGE", { field: "vault_prefs" });
      await refresh();
      setVaultMsg(t("settings.savedApplied"));
    } catch {
      setVaultMsg(t("errors.generic"));
    }
  }

  async function handleChangeEmail(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setAccountErr(null);
    setAccountMsg(null);
    try {
      // better-auth 1.7: changeEmail solo acepta newEmail (verifica la sesión).
      const result = await authClient.changeEmail({ newEmail });
      if (result.error !== null && result.error !== undefined) {
        setAccountErr(t("settings.accountChangeFailed"));
        return;
      }
      reportVaultEvent("SETTINGS_CHANGE", { field: "email" });
      setNewEmail("");
      setAccountMsg(t("settings.emailChanged"));
    } catch {
      setAccountErr(t("errors.generic"));
    }
  }

  async function handleChangePassword(event: React.FormEvent): Promise<void> {
    event.preventDefault();
    setAccountErr(null);
    setAccountMsg(null);
    try {
      const result = await authClient.changePassword({ currentPassword, newPassword, revokeOtherSessions: true });
      if (result.error !== null && result.error !== undefined) {
        setAccountErr(t("settings.accountChangeFailed"));
        return;
      }
      reportVaultEvent("SETTINGS_CHANGE", { field: "account_password" });
      setCurrentPassword("");
      setNewPassword("");
      setAccountMsg(t("settings.passwordChanged"));
    } catch {
      setAccountErr(t("errors.generic"));
    }
  }

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <MobileNav />
      <header>
        <h1 className="text-2xl font-semibold">{t("nav.settings")}</h1>
        <p className="vk-muted mt-1 text-sm">{t("settings.subtitle")}</p>
      </header>

      {/* F6-01 — Cuenta */}
      <section className="vk-panel rounded-2xl p-6">
        <h2 className="text-sm font-semibold">{t("settings.accountTitle")}</h2>
        <p className="vk-muted mt-1 text-xs">{sessionData?.user?.email}</p>
        <div className="mt-3 grid gap-6 md:grid-cols-2">
          <form onSubmit={(event) => void handleChangeEmail(event)} className="flex flex-col gap-2">
            <h3 className="text-xs font-medium">{t("settings.changeEmail")}</h3>
            <input className="vk-input text-sm" type="email" placeholder={t("settings.newEmail")} value={newEmail} onChange={(e) => setNewEmail(e.target.value)} required />
            <button type="submit" className="vk-btn-ghost text-sm self-start">
              {t("common.save")}
            </button>
          </form>
          <form onSubmit={(event) => void handleChangePassword(event)} className="flex flex-col gap-2">
            <h3 className="text-xs font-medium">{t("settings.changeLoginPassword")}</h3>
            <input className="vk-input text-sm" type="password" placeholder={t("settings.currentPassword")} value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required />
            <input className="vk-input text-sm" type="password" placeholder={t("settings.newPassword")} value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required minLength={10} />
            <button type="submit" className="vk-btn-ghost text-sm self-start">
              {t("common.save")}
            </button>
          </form>
        </div>
        {accountMsg !== null && <p className="mt-2 text-sm text-[var(--vk-success)]">{accountMsg}</p>}
        {accountErr !== null && <p className="vk-danger mt-2 text-sm">{accountErr}</p>}
      </section>

      {/* F6-01 — Autolock y portapapeles */}
      <section className="vk-panel rounded-2xl p-6">
        <h2 className="text-sm font-semibold">{t("settings.vaultPrefsTitle")}</h2>
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-sm">
            {t("settings.autoLock")}
            <input className="vk-input max-w-28 text-sm" type="number" min={1} max={240} value={autoLock} onChange={(e) => setAutoLock(e.target.value)} />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            {t("settings.clipboard")}
            <input className="vk-input max-w-28 text-sm" type="number" min={5} max={300} value={clipboard} onChange={(e) => setClipboard(e.target.value)} />
          </label>
          <button type="button" className="vk-btn-primary text-sm" onClick={() => void saveVaultPrefs()}>
            {t("common.save")}
          </button>
        </div>
        {vaultMsg !== null && <p className="mt-2 text-sm text-[var(--vk-success)]">{vaultMsg}</p>}
      </section>

      {/* F6-07 — Personalización */}
      <section className="vk-panel rounded-2xl p-6">
        <h2 className="text-sm font-semibold">{t("settings.personalizationTitle")}</h2>
        <div className="mt-3 grid gap-4 md:grid-cols-2">
          <label className="flex flex-col gap-1 text-sm">
            {t("settings.theme")}
            <select
              className="vk-input text-sm"
              value={preferences.theme}
              onChange={(e) => void preferences.update({ theme: e.target.value as "system" | "light" | "dark" })}
            >
              <option value="system">{t("settings.themeSystem")}</option>
              <option value="dark">{t("settings.themeDark")}</option>
              <option value="light">{t("settings.themeLight")}</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm">
            {t("settings.language")}
            <select
              className="vk-input text-sm"
              value={locale}
              onChange={(e) => {
                const next = e.target.value as "es" | "en";
                setLocale(next);
                void preferences.update({ locale: next });
              }}
            >
              <option value="es">Español</option>
              <option value="en">English</option>
            </select>
          </label>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={preferences.notifications}
              onChange={(e) => void preferences.update({ notifications: e.target.checked })}
            />
            {t("settings.notifications")}
          </label>
        </div>
      </section>

      {/* F6-02 — Dispositivos y sesiones */}
      <section className="vk-panel rounded-2xl p-6">
        <h2 className="text-sm font-semibold">{t("settings.devicesTitle")}</h2>
        <ul className="mt-2 flex flex-col divide-y divide-[var(--vk-border)] text-sm">
          {devices.map((device) => (
            <li key={device.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>
                {device.name}
                {device.trusted && <span className="ml-2 text-[var(--vk-success)]">✓</span>}
                <span className="vk-muted"> · {device.lastSeenAt.slice(0, 10)}</span>
              </span>
              <span className="flex gap-2">
                <button
                  type="button"
                  className="vk-muted text-xs underline"
                  onClick={() => {
                    void patchDevice(device.id, !device.trusted).then(() =>
                      setDevices((prev) => prev.map((entry) => (entry.id === device.id ? { ...entry, trusted: !entry.trusted } : entry))),
                    );
                  }}
                >
                  {device.trusted ? t("settings.deviceUntrust") : t("settings.deviceTrust")}
                </button>
                <button
                  type="button"
                  className="text-xs text-[var(--vk-danger)] underline"
                  onClick={() => {
                    void deleteDevice(device.id).then(() => setDevices((prev) => prev.filter((entry) => entry.id !== device.id)));
                  }}
                >
                  {t("settings.deviceForget")}
                </button>
              </span>
            </li>
          ))}
        </ul>
        <h3 className="mt-4 text-xs font-medium">{t("settings.sessionsTitle")}</h3>
        <ul className="mt-2 flex flex-col divide-y divide-[var(--vk-border)] text-sm">
          {sessions.map((entry) => (
            <li key={entry.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
              <span>
                {entry.isCurrent && <span className="mr-2 text-[var(--vk-success)]">●</span>}
                <span className="vk-muted">{entry.createdAt.slice(0, 16).replace("T", " ")}</span>
                {entry.userAgent !== null && <span className="vk-muted"> · {entry.userAgent.slice(0, 48)}</span>}
              </span>
              <button
                type="button"
                className="text-xs text-[var(--vk-danger)] underline"
                onClick={() => {
                  void authClient.revokeSession({ token: entry.id }).then(() => setSessions((prev) => prev.filter((other) => other.id !== entry.id)));
                }}
              >
                {t("settings.sessionRevoke")}
              </button>
            </li>
          ))}
        </ul>
        <p className="vk-muted mt-2 text-xs">{t("settings.revokeNote")}</p>
      </section>

      {/* F6-01/F6-06 — Maestra, recuperación y TOTP */}
      <section className="vk-panel rounded-2xl p-6">
        <h2 className="text-sm font-semibold">{t("settings.securityTitle")}</h2>
        <div className="mt-3">
          <SecuritySettings />
        </div>
      </section>

      {/* F6-04/F6-05 — Export/import y backups */}
      <section className="vk-panel rounded-2xl p-6">
        <h2 className="text-sm font-semibold">{t("settings.backupTitle")}</h2>
        <div className="mt-3">
          <BackupSettings />
        </div>
      </section>
    </div>
  );
}
