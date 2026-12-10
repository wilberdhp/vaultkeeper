"use client";

// Placeholder honesto (F2): el Analizador llega en la Fase 3 (F3-01, zxcvbn-ts
// 100 % local) según docs/DEVELOPMENT.md. Sin datos ficticios.
import { MobileNav } from "@/components/layout/sidebar";
import { useI18n } from "@/i18n/provider";

export default function AnalyzerPage() {
  const { t, locale } = useI18n();
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5">
      <MobileNav />
      <h1 className="text-2xl font-semibold">{t("nav.analyzer")}</h1>
      <section className="vk-panel rounded-2xl p-6 text-sm">
        <p className="vk-muted">
          {locale === "es"
            ? "Módulo planificado para la Fase 3 del plan (F3-01): analizador zxcvbn 100 % local, simulador educativo de ataques y detección opcional de filtraciones con k-anonymity vía HIBP. Mientras tanto, la medición de entropía está disponible en el Generador y la antigüedad de contraseñas en el Dashboard."
            : "Module planned for Phase 3 of the plan (F3-01): 100% local zxcvbn analyzer, educational attack simulator and optional breach detection via HIBP k-anonymity. Meanwhile, entropy measurement is available in the Generator and password age in the Dashboard."}
        </p>
      </section>
    </div>
  );
}
