// F2-09 — Generador de passphrases con diccionarios reales ES/EN.
// Los diccionarios se venden en el repo (src/modules/generator/dictionaries/)
// y se construyen de forma reproducible con scripts/build-dictionaries.mjs,
// que exige ≥ 7776 palabras tras deduplicar. Cada palabra aporta
// log2(|diccionario|) bits: EN 12.92, ES 13.00.
import { pickUniform, randomInt } from "@/modules/crypto/random";

export type PassphraseLanguage = "es" | "en";

export interface PassphraseOptions {
  language: PassphraseLanguage;
  /** 3–10 palabras. */
  wordCount: number;
  separator: "-" | "_" | " " | "." | ":";
  capitalize: boolean;
  /** Añade un número de 2 dígitos (00–99). */
  addNumber: boolean;
}

export interface DictionaryMeta {
  language: PassphraseLanguage;
  name: string;
  sourceUrl: string;
  license: string;
  wordCount: number;
  bitsPerWord: number;
}

interface LoadedDictionary {
  words: string[];
  meta: DictionaryMeta;
}

export const PASSPHRASE_WORDS_MIN = 3;
export const PASSPHRASE_WORDS_MAX = 10;

export const DEFAULT_PASSPHRASE_OPTIONS: PassphraseOptions = {
  language: "es",
  wordCount: 5,
  separator: "-",
  capitalize: false,
  addNumber: true,
};

const cache = new Map<PassphraseLanguage, LoadedDictionary>();

/** Carga (y cachea) el diccionario del idioma, validando el umbral del encargo. */
export async function loadDictionary(language: PassphraseLanguage): Promise<LoadedDictionary> {
  const cached = cache.get(language);
  if (cached) return cached;
  const dict = await import(`./dictionaries/${language}.json`);
  const data = dict.default as DictionaryMeta & { words: string[] };
  if (!Array.isArray(data.words) || data.words.length < 7776) {
    throw new Error(`diccionario ${language} inválido: menos de 7776 palabras`);
  }
  const loaded: LoadedDictionary = {
    words: data.words,
    meta: {
      language: data.language,
      name: data.name,
      sourceUrl: data.sourceUrl,
      license: data.license,
      wordCount: data.words.length,
      bitsPerWord: Number(Math.log2(data.words.length).toFixed(4)),
    },
  };
  cache.set(language, loaded);
  return loaded;
}

/** Entropía honesta de las opciones (palabras + capitalización + número). */
export function passphraseEntropyBits(meta: DictionaryMeta, options: PassphraseOptions): number {
  let bits = options.wordCount * Math.log2(meta.wordCount);
  if (options.capitalize) bits += options.wordCount; // 1 bit por palabra
  if (options.addNumber) bits += Math.log2(100); // 00–99
  return bits;
}

/** Genera una passphrase muestreando uniformemente con CSPRNG. */
export async function generatePassphrase(
  options: PassphraseOptions,
): Promise<{ phrase: string; entropyBits: number; meta: DictionaryMeta }> {
  if (options.wordCount < PASSPHRASE_WORDS_MIN || options.wordCount > PASSPHRASE_WORDS_MAX) {
    throw new RangeError(`el número de palabras debe estar entre ${PASSPHRASE_WORDS_MIN} y ${PASSPHRASE_WORDS_MAX}`);
  }
  const { words, meta } = await loadDictionary(options.language);
  const parts: string[] = [];
  for (let i = 0; i < options.wordCount; i++) {
    let word = pickUniform(words);
    if (options.capitalize) {
      word = word.charAt(0).toUpperCase() + word.slice(1);
    }
    parts.push(word);
  }
  if (options.addNumber) {
    const number = randomInt(100);
    parts.push(number.toString().padStart(2, "0"));
  }
  return {
    phrase: parts.join(options.separator),
    entropyBits: passphraseEntropyBits(meta, options),
    meta,
  };
}
