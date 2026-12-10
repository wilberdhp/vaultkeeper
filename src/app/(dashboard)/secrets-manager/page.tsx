"use client";

// Placeholder honesto (F2): Secrets Manager llega en la Fase 5 (F5-01+).
import { MobileNav } from "@/components/layout/sidebar";
import { useI18n } from "@/i18n/provider";

export default function SecretsManagerPage() {
  const { t, locale } = useI18n();
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5">
      <MobileNav />
      <h1 className="text-2xl font-semibold">{t("nav.secretsManager")}</h1>
      <section className="vk-panel rounded-2xl p-6 text-sm">
        <p className="vk-muted">
          {locale === "es"
            ? "Módulo planificado para la Fase 5: API keys, tokens, claves SSH y el gestor de variables de entorno por proyecto/entorno con import/export .env (ADR-08, formato F5). Los tipos de registro ya funcionan en Mi Bóveda; esta sección añadirá proyectos, entornos y plantillas."
            : "Module planned for Phase 5: API keys, tokens, SSH keys and the per-project/environment variables manager with .env import/export (ADR-08, F5 format). Record types already work in My Vault; this section will add projects, environments and templates."}
        </p>
      </section>
    </div>
  );
}
