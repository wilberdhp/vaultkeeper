"use client";

// F3 — Página Analizador (F3-04): análisis local (registro o manual),
// simulador educativo de ataques (F3-02) y comprobación de filtraciones HIBP
// con k-anonymity (F3-03). El análisis zxcvbn nunca sale del dispositivo; la
// única conexión externa (HIBP) exige consentimiento explícito.
import { useMemo, useState } from "react";
import { MobileNav } from "@/components/layout/sidebar";
import { AnalysisResultView } from "@/components/analyzer/analysis-result";
import {
  analyzePassword,
  type AnalysisResult,
} from "@/modules/analyzer/zxcvbn";
import { SCENARIOS, bruteForceEntropy, bruteForceSeconds, humanizeSeconds } from "@/modules/analyzer/crack-times";
import { passwordFields, type ItemType } from "@/modules/vault/item-payloads";
import { sha1Hex, prefixOf, lookupCount } from "@/modules/analyzer/hibp";
import { fetchPwnedRanges, reportVaultEvent } from "@/lib/client/api";
import { useVaultStore } from "@/stores/vault-store";
import { useI18n } from "@/i18n/provider";

interface PasswordItem {
  id: string;
  title: string;
  password: string;
}

interface BreachHit {
  itemId: string;
  title: string;
  count: number;
}

export default function AnalyzerPage() {
  const { t } = useI18n();
  const items = useVaultStore((s) => s.items);

  const passwordItems = useMemo<PasswordItem[]>(
    () =>
      items
        .filter((i) => {
          if (i.deleted) return false;
          const field = passwordFields[i.itemType];
          return field !== null && String(i.payload[field] ?? "") !== "";
        })
        .map((i) => ({
          id: i.id,
          title: i.title,
          password: String(i.payload[passwordFields[i.itemType] as string] ?? ""),
        })),
    [items],
  );

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <MobileNav />
      <header>
        <h1 className="text-2xl font-semibold">{t("analyzer.title")}</h1>
        <p className="vk-muted mt-1 text-sm">{t("analyzer.localNote")}</p>
      </header>

      <RecordAnalysis items={passwordItems} />
      <ManualAnalysis />
      <AttackSimulator />
      <HibpSection passwordItems={passwordItems} />
    </div>
  );
}

// ─── F3-01: análisis de un registro ───────────────────────────────────────────

function RecordAnalysis({ items }: { items: PasswordItem[] }) {
  const { t } = useI18n();
  const [selectedId, setSelectedId] = useState("");
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function analyze(): Promise<void> {
    const item = items.find((i) => i.id === selectedId);
    if (item === undefined) return;
    setBusy(true);
    setError(null);
    try {
      setResult(await analyzePassword(item.password));
    } catch {
      setError(t("errors.generic"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="vk-panel rounded-2xl p-6">
      <h2 className="mb-3 font-semibold">{t("analyzer.section.record")}</h2>
      {items.length === 0 ? (
        <p className="vk-muted text-sm">{t("analyzer.noPasswordItems")}</p>
      ) : (
        <div className="flex flex-col gap-3">
          <div className="flex gap-2">
            <select className="vk-input" value={selectedId} onChange={(e) => setSelectedId(e.target.value)}>
              <option value="">{t("analyzer.selectItem")}</option>
              {items.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.title}
                </option>
              ))}
            </select>
            <button type="button" className="vk-btn-primary whitespace-nowrap" disabled={busy || selectedId === ""} onClick={() => void analyze()}>
              {busy ? t("common.loading") : t("analyzer.analyze")}
            </button>
          </div>
          {error !== null && <p className="vk-danger text-sm">{error}</p>}
          {result !== null && <AnalysisResultView result={result} />}
        </div>
      )}
    </section>
  );
}

// ─── F3-01: análisis manual ───────────────────────────────────────────────────

function ManualAnalysis() {
  const { t } = useI18n();
  const [value, setValue] = useState("");
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [busy, setBusy] = useState(false);

  async function analyze(): Promise<void> {
    if (value === "") return;
    setBusy(true);
    try {
      setResult(await analyzePassword(value));
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="vk-panel rounded-2xl p-6">
      <h2 className="mb-1 font-semibold">{t("analyzer.section.manual")}</h2>
      <p className="vk-muted mb-3 text-xs">{t("analyzer.manualNote")}</p>
      <div className="flex gap-2">
        <input
          className="vk-input"
          type="password"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          autoComplete="off"
        />
        <button type="button" className="vk-btn-primary whitespace-nowrap" disabled={busy || value === ""} onClick={() => void analyze()}>
          {busy ? t("common.loading") : t("analyzer.analyze")}
        </button>
      </div>
      {result !== null && (
        <div className="mt-3">
          <AnalysisResultView result={result} />
        </div>
      )}
    </section>
  );
}

// ─── F3-02: simulador educativo ───────────────────────────────────────────────

function AttackSimulator() {
  const { t } = useI18n();
  const [charset, setCharset] = useState(88);
  const [length, setLength] = useState(12);

  const entropy = bruteForceEntropy(charset, length);

  function formatTime(seconds: number): string {
    const { unit, value } = humanizeSeconds(seconds);
    const rounded = unit === "instant" ? "" : value >= 10 ? Math.round(value).toString() : value.toFixed(1);
    return t(`analyzer.time.${unit}`, { value: rounded });
  }

  return (
    <section className="vk-panel rounded-2xl p-6">
      <h2 className="mb-1 font-semibold">{t("sim.title")}</h2>
      <p className="vk-muted mb-3 text-xs">{t("sim.note")}</p>
      <div className="grid gap-3 md:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm">
          {t("sim.charset")}: <strong>{charset}</strong>
          <input type="range" min={10} max={128} value={charset} onChange={(e) => setCharset(Number(e.target.value))} />
          <span className="vk-muted text-xs">{t("sim.charsetHint")}</span>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          {t("sim.length")}: <strong>{length}</strong>
          <input type="range" min={4} max={64} value={length} onChange={(e) => setLength(Number(e.target.value))} />
        </label>
      </div>
      <p className="mt-3 text-sm">
        {t("sim.entropy")}: <code>{entropy.toFixed(0)}</code> bits
      </p>
      <p className="mb-1 mt-3 font-medium text-sm">{t("sim.results")}</p>
      <div className="grid gap-1 sm:grid-cols-2">
        {SCENARIOS.map((scenario) => (
          <div key={scenario.key} className="flex items-center justify-between gap-2 rounded bg-[var(--vk-surface)] px-3 py-2 text-sm">
            <span className="vk-muted text-xs">{t(scenario.labelKey)}</span>
            <span className="font-mono text-xs">{formatTime(bruteForceSeconds(charset, length, scenario.guessesPerSecond))}</span>
          </div>
        ))}
      </div>
    </section>
  );
}

// ─── F3-03: HIBP con k-anonymity ──────────────────────────────────────────────

function HibpSection({ passwordItems }: { passwordItems: PasswordItem[] }) {
  const { t } = useI18n();
  const [consent, setConsent] = useState(false);
  const [checking, setChecking] = useState(false);
  const [progress, setProgress] = useState({ current: 0, total: 0 });
  const [hits, setHits] = useState<BreachHit[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function checkAll(): Promise<void> {
    if (!consent || passwordItems.length === 0) return;
    setChecking(true);
    setError(null);
    setHits(null);
    setProgress({ current: 0, total: passwordItems.length });
    const found: BreachHit[] = [];
    try {
      for (const [index, item] of passwordItems.entries()) {
        const sha1 = await sha1Hex(item.password);
        const ranges = await fetchPwnedRanges(prefixOf(sha1));
        const count = lookupCount(sha1, ranges);
        if (count > 0) found.push({ itemId: item.id, title: item.title, count });
        setProgress({ current: index + 1, total: passwordItems.length });
      }
      setHits(found);
      // Hechos, nunca contenido: nº de registros comprobados y hallados.
      reportVaultEvent("BREACH_CHECK", { checked: String(passwordItems.length), found: String(found.length) });
    } catch {
      setError(t("hibp.error"));
    } finally {
      setChecking(false);
    }
  }

  return (
    <section className="vk-panel rounded-2xl p-6">
      <h2 className="mb-1 font-semibold">{t("hibp.title")}</h2>
      <p className="vk-muted mb-3 text-xs">{t("hibp.note")}</p>
      <label className="mb-3 flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-1" checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        <span>{t("hibp.consent")}</span>
      </label>
      <button type="button" className="vk-btn-primary text-sm" disabled={!consent || checking || passwordItems.length === 0} onClick={() => void checkAll()}>
        {checking ? t("hibp.checking", { current: progress.current, total: progress.total }) : t("hibp.checkAll")}
      </button>
      {error !== null && <p className="vk-danger mt-2 text-sm">{error}</p>}
      {hits !== null && !checking && (
        <div className="mt-3 text-sm">
          {hits.length === 0 ? (
            <p className="text-[var(--vk-success)]">{t("hibp.noneFound")}</p>
          ) : (
            <div>
              <p className="vk-danger mb-2">{t("hibp.found", { count: hits.length })}</p>
              <ul className="flex flex-col gap-1">
                {hits.map((hit) => (
                  <li key={hit.itemId} className="rounded bg-[var(--vk-surface)] px-3 py-2">
                    {hit.title} — <span className="vk-muted">{t("hibp.item", { count: hit.count })}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p className="vk-muted mt-2 text-xs">{t("hibp.auditNote")}</p>
        </div>
      )}
    </section>
  );
}
