"use client";

// Placeholder honesto (F2): el Centro de Seguridad completo llega en la Fase 4.
import { MobileNav } from "@/components/layout/sidebar";
import { useI18n } from "@/i18n/provider";

export default function SecurityCenterPage() {
  const { t, locale } = useI18n();
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5">
      <MobileNav />
      <h1 className="text-2xl font-semibold">{t("nav.securityCenter")}</h1>
      <section className="vk-panel rounded-2xl p-6 text-sm">
        <p className="vk-muted">
          {locale === "es"
            ? "Módulo planificado para la Fase 4: score de la bóveda, contraseñas reutilizadas/débiles/viejas, auditoría de configuración, detección de filtraciones (HIBP) y backups cifrados. Las métricas básicas (edad de contraseñas, expiraciones) ya son visibles en el Dashboard."
            : "Module planned for Phase 4: vault score, reused/weak/old passwords, configuration audit, breach detection (HIBP) and encrypted backups. Basic metrics (password age, expiry) are already visible in the Dashboard."}
        </p>
      </section>
    </div>
  );
}
