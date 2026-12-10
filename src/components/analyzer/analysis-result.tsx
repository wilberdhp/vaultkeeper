"use client";

// F3-01/02 — Presentación de resultados de análisis (compartido entre el visor
// de Mi Bóveda y la página Analizador). Nunca muestra el valor analizado.
import type { AnalysisResult } from "@/modules/analyzer/zxcvbn";
import { SCENARIOS, humanizeSeconds } from "@/modules/analyzer/crack-times";
import { useI18n } from "@/i18n/provider";

const SCORE_COLORS = ["var(--vk-danger)", "var(--vk-danger)", "var(--vk-warning)", "var(--vk-primary)", "var(--vk-success)"] as const;

export function ScoreBadge({ score }: { score: number }) {
  const { t } = useI18n();
  return (
    <span
      className="rounded-full px-3 py-1 text-sm font-medium text-white"
      style={{ backgroundColor: SCORE_COLORS[score] ?? "var(--vk-primary)" }}
    >
      {score}/4 · {t(`analyzer.score.${score}`)}
    </span>
  );
}

export function AnalysisResultView({ result }: { result: AnalysisResult }) {
  const { t } = useI18n();

  function formatTime(seconds: number): string {
    const { unit, value } = humanizeSeconds(seconds);
    const rounded = unit === "instant" ? "" : value >= 10 ? Math.round(value).toString() : value.toFixed(1);
    return t(`analyzer.time.${unit}`, { value: rounded });
  }

  return (
    <div className="flex flex-col gap-3 text-sm">
      <div className="flex flex-wrap items-center gap-3">
        <ScoreBadge score={result.score} />
        <span className="vk-muted">
          {t("analyzer.guesses")}: <code>{result.guessesLog10.toFixed(1)}</code>
        </span>
      </div>

      <div>
        <p className="mb-1 font-medium">{t("analyzer.crackTimes")}</p>
        <div className="grid gap-1 sm:grid-cols-2">
          {SCENARIOS.map((scenario) => (
            <div key={scenario.key} className="flex items-center justify-between gap-2 rounded bg-[var(--vk-surface)] px-3 py-2">
              <span className="vk-muted text-xs">{t(scenario.labelKey)}</span>
              <span className="font-mono text-xs">{formatTime(result.crackTimesSeconds[scenario.key])}</span>
            </div>
          ))}
        </div>
      </div>

      {result.warningKey !== null && (
        <div>
          <p className="mb-1 font-medium">{t("analyzer.feedback.warning")}</p>
          <p className="vk-danger text-xs">{t(`fb.warning.${result.warningKey}`)}</p>
        </div>
      )}

      {result.suggestionKeys.length > 0 && (
        <div>
          <p className="mb-1 font-medium">{t("analyzer.feedback.suggestions")}</p>
          <ul className="list-disc pl-5 text-xs">
            {result.suggestionKeys.map((key) => (
              <li key={key}>{t(`fb.suggestion.${key}`)}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
