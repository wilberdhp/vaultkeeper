// F3-01 — Analizador zxcvbn-ts 100 % local. Los paquetes se importan de forma
// diferida (code-splitting) y se inicializan una sola vez con el diccionario
// español vendido (8192 palabras) como diccionario adicional: permite detectar
// palabras españolas frecuentes que los diccionarios EN no cubren.
// Nada sale del dispositivo: el análisis no hace ninguna petición de red.
import type { Score, ZxcvbnResult } from "@zxcvbn-ts/core";

export interface AnalysisResult {
  /** 0–4 según zxcvbn. */
  score: Score;
  /** log10 de conjeturas estimadas. */
  guessesLog10: number;
  crackTimesSeconds: ZxcvbnResult["crackTimesSeconds"];
  /** Clave i18n del aviso (fb.warning.<key>) o null. */
  warningKey: string | null;
  /** Claves i18n de sugerencias (fb.suggestion.<key>). */
  suggestionKeys: string[];
}

let initPromise: Promise<void> | null = null;

async function ensureInit(): Promise<void> {
  if (initPromise === null) {
    initPromise = (async () => {
      const [{ zxcvbnOptions }, common, en, es] = await Promise.all([
        import("@zxcvbn-ts/core"),
        import("@zxcvbn-ts/language-common"),
        import("@zxcvbn-ts/language-en"),
        import("@/modules/generator/dictionaries/es.json"),
      ]);
      zxcvbnOptions.setOptions({
        // Diccionarios EN (frecuencia) + diceware EFF + español vendido (F2-09).
        dictionary: {
          ...common.dictionary,
          ...en.dictionary,
          es_diceware: es.default.words,
        },
        graphs: common.adjacencyGraphs,
        // Sin translations: zxcvbn devuelve claves y las resolvemos con i18n es/en.
      });
    })();
  }
  return initPromise;
}

export async function analyzePassword(password: string): Promise<AnalysisResult> {
  await ensureInit();
  const { zxcvbn } = await import("@zxcvbn-ts/core");
  const result = zxcvbn(password);
  return {
    score: result.score,
    guessesLog10: result.guessesLog10,
    crackTimesSeconds: result.crackTimesSeconds,
    warningKey: result.feedback.warning,
    suggestionKeys: result.feedback.suggestions,
  };
}
