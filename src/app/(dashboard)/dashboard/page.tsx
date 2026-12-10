"use client";

// F2-02 — Dashboard: 10 indicadores en tiempo real + 4 gráficos Recharts +
// flujos de seguridad de claves (F1-08). Nada de datos ficticios: si la bóveda
// está vacía, se muestra el estado vacío con la acción sugerida.
import { useEffect, useState } from "react";
import Link from "next/link";
import { Indicators } from "@/components/dashboard/indicators";
import { Charts } from "@/components/dashboard/charts";
import { ChangeMasterPasswordForm } from "@/components/vault/change-master-form";
import { RegenerateRecoveryKeyForm } from "@/components/vault/regenerate-recovery-form";
import { MobileNav } from "@/components/layout/sidebar";
import { useVaultStore } from "@/stores/vault-store";
import { useI18n } from "@/i18n/provider";

const STATUS_ITEMS: { done: boolean; es: string; en: string }[] = [
  { done: true, es: "Autenticación con Argon2id en servidor (better-auth, sesiones en DB)", en: "Server-side Argon2id authentication (better-auth, DB sessions)" },
  { done: true, es: "Desbloqueo Zero-Knowledge: la maestra nunca sale del navegador", en: "Zero-Knowledge unlock: the master password never leaves the browser" },
  { done: true, es: "CRUD de Mi Bóveda con cifrado, versionado y papelera de 24 h", en: "Vault CRUD with encryption, versioning and 24 h trash" },
  { done: true, es: "Generador de contraseñas y passphrases ES/EN con entropía medida", en: "Password & ES/EN passphrase generators with measured entropy" },
  { done: true, es: "Auditoría append-only con cadena de hashes verificable", en: "Append-only audit log with verifiable hash chain" },
  { done: true, es: "Analizador zxcvbn 100 % local, simulador de ataques y HIBP (k-anonymity)", en: "Fully local zxcvbn analyzer, attack simulator and HIBP (k-anonymity)" },
  { done: true, es: "Secrets Manager: campos §9, proyectos, alertas de expiración/rotación", en: "Secrets Manager: §9 fields, projects, expiry/rotation alerts" },
  { done: true, es: "Centro de Seguridad: score, reutilizadas/débiles/viejas y configuración", en: "Security Center: score, reused/weak/stale secrets and configuration" },
  { done: true, es: "Environment Manager: proyectos §10.1, entornos, variables .env cifradas, import/export y comparación", en: "Environment Manager: §10.1 projects, environments, encrypted .env variables, import/export and compare" },
  { done: true, es: "Administración: cuenta, maestra, MFA TOTP, dispositivos, export/import y backups", en: "Administration: account, master key, TOTP MFA, devices, export/import and backups" },
  { done: false, es: "Endurecimiento y despliegue (e2e, Docker, CI): Fase 7", en: "Hardening and deployment (e2e, Docker, CI): Phase 7" },
];

export default function DashboardPage() {
  const { t, locale } = useI18n();
  const items = useVaultStore((s) => s.items);
  const hydrated = useVaultStore((s) => s.hydrated);
  const corruptCount = useVaultStore((s) => s.corruptCount);

  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const isEmpty = hydrated && items.filter((i) => !i.deleted).length === 0;

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-6">
      <MobileNav />
      <header>
        <h1 className="text-2xl font-semibold">{t("dash.title")}</h1>
        <p className="vk-muted mt-1 text-sm">{t("dash.subtitle")}</p>
      </header>

      {corruptCount > 0 && (
        <p className="vk-danger text-sm">{t("vault.corruptWarning", { count: corruptCount })}</p>
      )}

      <Indicators />

      {mounted && isEmpty && (
        <div className="vk-panel rounded-xl p-4 text-sm">
          <p className="vk-muted">{t("dash.noData")}</p>
          <Link href="/vault/new" className="mt-2 inline-block text-[var(--vk-primary-hover)] underline">
            {t("vault.newItem")}
          </Link>
        </div>
      )}

      <Charts />

      <section className="vk-panel rounded-2xl p-6">
        <h2 className="text-lg font-semibold">{t("dash.security")}</h2>
        <p className="vk-muted mb-4 mt-1 text-sm">{t("dash.securityNote")}</p>
        <div className="grid gap-8 md:grid-cols-2">
          <ChangeMasterPasswordForm />
          <RegenerateRecoveryKeyForm />
        </div>
      </section>

      <section className="vk-panel rounded-2xl p-6">
        <h2 className="text-lg font-semibold">{t("dash.statusList.title")}</h2>
        <ul className="mt-3 flex flex-col gap-2 text-sm">
          {STATUS_ITEMS.map((entry) => (
            <li key={entry.es} className={entry.done ? "" : "vk-muted"}>
              {entry.done ? "✔ " : "— "}
              {locale === "es" ? entry.es : entry.en}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
