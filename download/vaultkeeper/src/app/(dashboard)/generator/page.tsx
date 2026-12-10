"use client";

// F2-08/F2-09 — Generador: pestañas de contraseña y passphrase con entropía
// medida en vivo. El resultado solo vive en memoria hasta que el usuario lo
// copia (con autolimpieza).
import { useState, useEffect } from "react";
import { Copy } from "lucide-react";
import {
  DEFAULT_PASSWORD_OPTIONS,
  DEFAULT_PASSPHRASE_OPTIONS,
  generatePassword,
  passwordEntropyBits,
  selectedCharsets,
  strengthLabel,
  generatePassphrase,
  loadDictionary,
  PASSPHRASE_WORDS_MIN,
  PASSPHRASE_WORDS_MAX,
  type PasswordOptions,
  type PassphraseOptions,
} from "@/modules/generator";
import { copyWithAutoClear } from "@/lib/client/api";
import { MobileNav } from "@/components/layout/sidebar";
import { useI18n } from "@/i18n/provider";

const SEPARATORS = ["-", "_", " ", ".", ":"] as const;

export default function GeneratorPage() {
  const { t } = useI18n();
  const [tab, setTab] = useState<"password" | "passphrase">("password");

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5">
      <MobileNav />
      <h1 className="text-2xl font-semibold">{t("gen.title")}</h1>
      <div className="flex gap-2">
        {(["password", "passphrase"] as const).map((mode) => (
          <button
            key={mode}
            type="button"
            onClick={() => setTab(mode)}
            className={`rounded-lg px-4 py-2 text-sm ${tab === mode ? "bg-[var(--vk-primary)] text-white" : "vk-muted bg-[var(--vk-surface)]"}`}
          >
            {mode === "password" ? t("gen.passwordTab") : t("gen.passphraseTab")}
          </button>
        ))}
      </div>
      {tab === "password" ? <PasswordPanel /> : <PassphrasePanel />}
    </div>
  );
}

function PasswordPanel() {
  const { t } = useI18n();
  const [options, setOptions] = useState<PasswordOptions>(DEFAULT_PASSWORD_OPTIONS);
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);

  const bits = passwordEntropyBits(options);

  function generate(): void {
    try {
      setValue(generatePassword(options));
      setError(null);
    } catch (err) {
      setValue("");
      setError(err instanceof RangeError ? t("gen.needSets") : t("errors.generic"));
    }
  }

  return (
    <div className="vk-panel flex flex-col gap-4 rounded-2xl p-6">
      <div className="flex items-center gap-2">
        <code className="vk-panel min-h-12 flex-1 rounded-lg p-3 font-mono text-sm break-all">{value === "" ? "—" : value}</code>
        <button
          type="button"
          aria-label={t("common.copy")}
          className="vk-muted rounded p-2 hover:bg-[var(--vk-surface)]"
          onClick={() => void copyWithAutoClear(value, 30)}
        >
          <Copy size={18} />
        </button>
      </div>
      <button type="button" className="vk-btn-primary" onClick={generate}>
        {t("gen.generate")}
      </button>

      <label className="flex flex-col gap-1 text-sm">
        {t("gen.length")}: <strong>{options.length}</strong>
        <input
          type="range"
          min={8}
          max={128}
          value={options.length}
          onChange={(e) => setOptions((prev) => ({ ...prev, length: Number(e.target.value) }))}
        />
      </label>

      <fieldset className="flex flex-col gap-2 text-sm">
        <legend className="mb-1">{t("gen.charsets")}</legend>
        {(
          [
            ["lower", "gen.lower"],
            ["upper", "gen.upper"],
            ["digits", "gen.digits"],
            ["symbols", "gen.symbols"],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={options[key]}
              onChange={(e) => setOptions((prev) => ({ ...prev, [key]: e.target.checked }))}
            />
            {t(label)}
          </label>
        ))}
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={options.excludeAmbiguous}
            onChange={(e) => setOptions((prev) => ({ ...prev, excludeAmbiguous: e.target.checked }))}
          />
          {t("gen.excludeAmbiguous")}
        </label>
        <p className="vk-muted text-xs">
          {t("gen.charsets")}: {selectedCharsets(options).reduce((acc, s) => acc + s.length, 0)}
        </p>
      </fieldset>

      {error !== null && <p className="vk-danger text-sm">{error}</p>}
      <p className="text-sm">{t("gen.entropy", { bits: bits.toFixed(0), strength: strengthLabel(bits, t) })}</p>
    </div>
  );
}

function PassphrasePanel() {
  const { t } = useI18n();
  const [options, setOptions] = useState<PassphraseOptions>(DEFAULT_PASSPHRASE_OPTIONS);
  const [value, setValue] = useState("");
  const [bits, setBits] = useState(0);
  const [dictInfo, setDictInfo] = useState<{ count: number; bits: number; source: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function generate(): Promise<void> {
    try {
      const result = await generatePassphrase(options);
      setValue(result.phrase);
      setBits(result.entropyBits);
      setDictInfo({ count: result.meta.wordCount, bits: result.meta.bitsPerWord, source: result.meta.sourceUrl });
      setError(null);
    } catch (err) {
      setValue("");
      setBits(0);
      setError(err instanceof RangeError ? `${t("gen.words")}: ${PASSPHRASE_WORDS_MIN}–${PASSPHRASE_WORDS_MAX}` : t("errors.generic"));
    }
  }

  // Información del diccionario al montar y al cambiar idioma (efecto, no render).
  useEffect(() => {
    void loadDictionary(options.language)
      .then((d) => setDictInfo({ count: d.meta.wordCount, bits: d.meta.bitsPerWord, source: d.meta.sourceUrl }))
      .catch(() => undefined);
  }, [options.language]);

  return (
    <div className="vk-panel flex flex-col gap-4 rounded-2xl p-6">
      <div className="flex items-center gap-2">
        <code className="vk-panel min-h-12 flex-1 rounded-lg p-3 font-mono text-sm break-all">{value === "" ? "—" : value}</code>
        <button
          type="button"
          aria-label={t("common.copy")}
          className="vk-muted rounded p-2 hover:bg-[var(--vk-surface)]"
          onClick={() => void copyWithAutoClear(value, 30)}
        >
          <Copy size={18} />
        </button>
      </div>
      <button type="button" className="vk-btn-primary" onClick={() => void generate()}>
        {t("gen.generate")}
      </button>

      <div className="grid gap-3 md:grid-cols-2">
        <label className="flex flex-col gap-1 text-sm">
          {t("gen.language")}
          <select
            className="vk-input"
            value={options.language}
            onChange={(e) => setOptions((prev) => ({ ...prev, language: e.target.value as PassphraseOptions["language"] }))}
          >
            <option value="es">Español</option>
            <option value="en">English</option>
          </select>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          {t("gen.words")}: <strong>{options.wordCount}</strong>
          <input
            type="range"
            min={PASSPHRASE_WORDS_MIN}
            max={PASSPHRASE_WORDS_MAX}
            value={options.wordCount}
            onChange={(e) => setOptions((prev) => ({ ...prev, wordCount: Number(e.target.value) }))}
          />
        </label>
        <label className="flex flex-col gap-1 text-sm">
          {t("gen.separator")}
          <select
            className="vk-input"
            value={options.separator}
            onChange={(e) => setOptions((prev) => ({ ...prev, separator: e.target.value as PassphraseOptions["separator"] }))}
          >
            {SEPARATORS.map((sep) => (
              <option key={sep} value={sep}>
                {sep === " " ? "(espacio)" : sep}
              </option>
            ))}
          </select>
        </label>
        <div className="flex flex-col justify-center gap-2 text-sm">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={options.capitalize}
              onChange={(e) => setOptions((prev) => ({ ...prev, capitalize: e.target.checked }))}
            />
            {t("gen.capitalize")}
          </label>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={options.addNumber}
              onChange={(e) => setOptions((prev) => ({ ...prev, addNumber: e.target.checked }))}
            />
            {t("gen.addNumber")}
          </label>
        </div>
      </div>

      {error !== null && <p className="vk-danger text-sm">{error}</p>}
      {bits > 0 && (
        <p className="text-sm">{t("gen.entropy", { bits: bits.toFixed(0), strength: strengthLabel(bits, t) })}</p>
      )}
      {dictInfo !== null && (
        <p className="vk-muted text-xs">
          {t("gen.dictInfo", { count: dictInfo.count, bits: dictInfo.bits, source: dictInfo.source })}
        </p>
      )}
    </div>
  );
}
