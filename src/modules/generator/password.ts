// F2-08 — Generador de contraseñas con CSPRNG (SEC-15) y entropía medida.
// La entropía mostrada es la fórmula estándar H = L · log2(|alfabeto|); el
// esquema «garantía por conjunto + barajado» da una distribución al menos tan
// uniforme como el muestreo iid, así que el valor es una cota inferior honesta.
import { pickUniform, randomInt } from "@/modules/crypto/random";

export interface PasswordOptions {
  /** 8–128 caracteres. */
  length: number;
  lower: boolean;
  upper: boolean;
  digits: boolean;
  symbols: boolean;
  /** Excluye caracteres visualmente ambiguos: i l 1 L o O 0. */
  excludeAmbiguous: boolean;
}

export const PASSWORD_LENGTH_MIN = 8;
export const PASSWORD_LENGTH_MAX = 128;

export const DEFAULT_PASSWORD_OPTIONS: PasswordOptions = {
  length: 20,
  lower: true,
  upper: true,
  digits: true,
  symbols: true,
  excludeAmbiguous: false,
};

const LOWER = "abcdefghijklmnopqrstuvwxyz";
const UPPER = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
const DIGITS = "0123456789";
const SYMBOLS = "!@#$%^&*()-_=+[]{}<>?/.,;:";
const AMBIGUOUS = new Set(["i", "l", "1", "L", "o", "O", "0"]);

function filterSet(set: string, excludeAmbiguous: boolean): string {
  if (!excludeAmbiguous) return set;
  return [...set].filter((c) => !AMBIGUOUS.has(c)).join("");
}

/** Conjuntos seleccionados (no vacíos) tras aplicar exclusiones. */
export function selectedCharsets(options: PasswordOptions): string[] {
  const sets: string[] = [];
  if (options.lower) sets.push(filterSet(LOWER, options.excludeAmbiguous));
  if (options.upper) sets.push(filterSet(UPPER, options.excludeAmbiguous));
  if (options.digits) sets.push(filterSet(DIGITS, options.excludeAmbiguous));
  if (options.symbols) sets.push(filterSet(SYMBOLS, options.excludeAmbiguous));
  return sets;
}

/** Entropía en bits de una contraseña con estas opciones (cota inferior). */
export function passwordEntropyBits(options: PasswordOptions): number {
  const sets = selectedCharsets(options);
  if (sets.length === 0 || options.length <= 0) return 0;
  const poolSize = sets.reduce((acc, s) => acc + s.length, 0);
  return options.length * Math.log2(poolSize);
}

/** Barajado Fisher–Yates con CSPRNG (sin Math.random). */
function shuffle(chars: string[]): string[] {
  for (let i = chars.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    const tmp = chars[i] as string;
    chars[i] = chars[j] as string;
    chars[j] = tmp;
  }
  return chars;
}

/**
 * Genera una contraseña garantizando al menos un carácter de cada conjunto
 * seleccionado. Lanza RangeError si las opciones son imposibles.
 */
export function generatePassword(options: PasswordOptions): string {
  const sets = selectedCharsets(options);
  if (sets.length === 0) {
    throw new RangeError("selecciona al menos un conjunto de caracteres");
  }
  if (options.length < PASSWORD_LENGTH_MIN || options.length > PASSWORD_LENGTH_MAX) {
    throw new RangeError(`la longitud debe estar entre ${PASSWORD_LENGTH_MIN} y ${PASSWORD_LENGTH_MAX}`);
  }
  if (options.length < sets.length) {
    throw new RangeError("la longitud es menor que el número de conjuntos seleccionados");
  }
  const chars: string[] = sets.map((set) => pickUniform([...set]));
  const union = sets.join("");
  while (chars.length < options.length) {
    chars.push(pickUniform([...union]));
  }
  return shuffle(chars).join("");
}

/** Etiqueta cualitativa de fortaleza (SEC: ≥80 bits sólida, ≥128 excelente). */
export function strengthLabel(bits: number, t: (key: string) => string): string {
  if (bits < 40) return t("gen.strength.veryWeak");
  if (bits < 60) return t("gen.strength.weak");
  if (bits < 80) return t("gen.strength.fair");
  if (bits < 128) return t("gen.strength.strong");
  return t("gen.strength.excellent");
}
