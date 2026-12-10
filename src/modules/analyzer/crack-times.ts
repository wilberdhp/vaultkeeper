// F3-02 — Estimación de tiempos de craqueo y simulador educativo.
// Los cuatro escenarios son los supuestos estándar de zxcvbn (DROPBOX):
// en línea limitado, en línea sin límite, hash lento fuera de línea y hash
// rápido fuera de línea (GPU). Es EDUCATIVO: un atacante real usa diccionarios
// y reglas, por eso zxcvbn (patrones) complementa la entropía pura.
export type ScenarioKey =
  | "onlineThrottling100PerHour"
  | "onlineNoThrottling10PerSecond"
  | "offlineSlowHashing1e4PerSecond"
  | "offlineFastHashing1e10PerSecond";

export const SCENARIOS: { key: ScenarioKey; labelKey: string; guessesPerSecond: number }[] = [
  { key: "onlineThrottling100PerHour", labelKey: "analyzer.scenario.onlineThrottling", guessesPerSecond: 100 / 3600 },
  { key: "onlineNoThrottling10PerSecond", labelKey: "analyzer.scenario.onlineNoThrottling", guessesPerSecond: 10 },
  { key: "offlineSlowHashing1e4PerSecond", labelKey: "analyzer.scenario.offlineSlow", guessesPerSecond: 1e4 },
  { key: "offlineFastHashing1e10PerSecond", labelKey: "analyzer.scenario.offlineFast", guessesPerSecond: 1e10 },
];

/** Humaniza segundos en la unidad más legible (para i18n es/en). */
export function humanizeSeconds(seconds: number): { unit: string; value: number } {
  if (seconds < 1) return { unit: "instant", value: seconds };
  if (seconds < 60) return { unit: "seconds", value: seconds };
  const minutes = seconds / 60;
  if (minutes < 60) return { unit: "minutes", value: minutes };
  const hours = minutes / 60;
  if (hours < 24) return { unit: "hours", value: hours };
  const days = hours / 24;
  if (days < 30) return { unit: "days", value: days };
  const months = days / 30;
  if (months < 12) return { unit: "months", value: months };
  const years = days / 365;
  if (years < 100) return { unit: "years", value: years };
  return { unit: "centuries", value: years / 100 };
}

/** Entropía en bits de una búsqueda exhaustiva sobre un alfabeto uniforme. */
export function bruteForceEntropy(charsetSize: number, length: number): number {
  if (charsetSize <= 1 || length <= 0) return 0;
  return length * Math.log2(charsetSize);
}

/** Tiempo estimado (segundos) de fuerza bruta en un escenario dado. */
export function bruteForceSeconds(charsetSize: number, length: number, guessesPerSecond: number): number {
  return Math.pow(2, bruteForceEntropy(charsetSize, length)) / guessesPerSecond;
}

/** Etiqueta del escenario más rápido (mejor caso para el atacante). */
export function fastestScenarioSeconds(charsetSize: number, length: number): number {
  const fastest = SCENARIOS[SCENARIOS.length - 1]!;
  return bruteForceSeconds(charsetSize, length, fastest.guessesPerSecond);
}
