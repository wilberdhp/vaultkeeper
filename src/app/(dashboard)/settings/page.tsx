"use client";

// Placeholder honesto (F2): la Configuración completa llega en la Fase 6
// (autolock configurable, TOTP, dispositivos, backups). El idioma se cambia en
// la barra lateral (F2-01).
import { MobileNav } from "@/components/layout/sidebar";
import { useI18n } from "@/i18n/provider";

export default function SettingsPage() {
  const { t, locale } = useI18n();
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5">
      <MobileNav />
      <h1 className="text-2xl font-semibold">{t("nav.settings")}</h1>
      <section className="vk-panel rounded-2xl p-6 text-sm">
        <p className="vk-muted">
          {locale === "es"
            ? "Configuración completa en la Fase 6 (F6-01): autolock configurable, TOTP MFA, gestión de dispositivos autorizados, export/import cifrado y purgas programadas. El selector de idioma (es/en) está en la barra lateral."
            : "Full settings arrive in Phase 6 (F6-01): configurable autolock, TOTP MFA, authorized device management, encrypted export/import and scheduled purges. The language switcher (es/en) lives in the sidebar."}
        </p>
      </section>
    </div>
  );
}
