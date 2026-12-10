"use client";

// F3-01 — Integración en el visor: botón «Analizar seguridad» que ejecuta
// zxcvbn LOCALMENTE sobre el campo contraseña del registro. El valor no se
// muestra ni viaja; solo el resultado del análisis.
import { useState } from "react";
import { analyzePassword, type AnalysisResult } from "@/modules/analyzer/zxcvbn";
import { passwordFields } from "@/modules/vault/item-payloads";
import { AnalysisResultView } from "@/components/analyzer/analysis-result";
import { useVaultStore } from "@/stores/vault-store";
import { useI18n } from "@/i18n/provider";

export function ItemAnalysis({ itemId }: { itemId: string }) {
  const { t } = useI18n();
  const item = useVaultStore((s) => s.items.find((i) => i.id === itemId));
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  if (item === undefined) return null;
  const passwordField = passwordFields[item.itemType];
  const passwordValue = passwordField !== null ? String(item.payload[passwordField] ?? "") : "";
  if (passwordField === null || passwordValue === "") return null;

  async function run(): Promise<void> {
    setBusy(true);
    setError(null);
    try {
      const analysis = await analyzePassword(passwordValue);
      setResult(analysis);
    } catch {
      setError(t("errors.generic"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="vk-panel rounded-xl p-4">
      <p className="vk-muted mb-2 text-xs">{t("analyzer.viewer.title")}</p>
      <button type="button" className="vk-btn-primary text-sm" onClick={() => void run()} disabled={busy}>
        {busy ? t("common.loading") : t("analyzer.viewer.run")}
      </button>
      {error !== null && <p className="vk-danger mt-2 text-sm">{error}</p>}
      {result !== null && (
        <div className="mt-3">
          <AnalysisResultView result={result} />
        </div>
      )}
    </section>
  );
}
