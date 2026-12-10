// F2-09 — Pruebas del generador de passphrases: los diccionarios vendidos
// deben tener ≥7776 palabras (criterio del encargo), las frases solo usan
// palabras del diccionario y el muestreo es uniforme.
import { describe, expect, it } from "vitest";
import {
  generatePassphrase,
  loadDictionary,
  passphraseEntropyBits,
  DEFAULT_PASSPHRASE_OPTIONS,
} from "@/modules/generator/passphrase";

describe("diccionarios vendidos (F2-09)", () => {
  it("EN ≥ 7776 palabras", async () => {
    const { meta } = await loadDictionary("en");
    expect(meta.wordCount).toBeGreaterThanOrEqual(7776);
  });

  it("ES ≥ 7776 palabras", async () => {
    const { meta } = await loadDictionary("es");
    expect(meta.wordCount).toBeGreaterThanOrEqual(7776);
  });

  it("los diccionarios declaran fuente y licencia (atribución obligatoria)", async () => {
    for (const lang of ["en", "es"] as const) {
      const { meta } = await loadDictionary(lang);
      expect(meta.sourceUrl.startsWith("https://")).toBe(true);
      expect(meta.license.length).toBeGreaterThan(3);
    }
  });

  it("sin duplicados ni palabras con caracteres fuera del rango", async () => {
    const { words } = await loadDictionary("es");
    expect(new Set(words).size).toBe(words.length);
    for (const word of words.slice(0, 500)) {
      expect(/^[a-záéíóúüñ-]+$/.test(word)).toBe(true);
    }
  });
});

describe("generación de passphrases", () => {
  it("usa solo palabras del diccionario y respalda el formato", async () => {
    const { words } = await loadDictionary("es");
    const set = new Set(words);
    const result = await generatePassphrase({ ...DEFAULT_PASSPHRASE_OPTIONS, capitalize: false, addNumber: false });
    const parts = result.phrase.split(DEFAULT_PASSPHRASE_OPTIONS.separator);
    expect(parts.length).toBe(5);
    for (const part of parts) expect(set.has(part)).toBe(true);
  });

  it("añade número de 2 dígitos y capitaliza según opciones", async () => {
    const result = await generatePassphrase({ ...DEFAULT_PASSPHRASE_OPTIONS, capitalize: true, addNumber: true });
    const parts = result.phrase.split("-");
    const last = parts[parts.length - 1] as string;
    expect(/^\d{2}$/.test(last)).toBe(true);
    for (const part of parts.slice(0, -1)) {
      expect(part[0]).toMatch(/[A-ZÁÉÍÓÚÜÑ]/);
    }
  });

  it("entropía = w·log2(N) + capitalización + número", async () => {
    const { meta } = await loadDictionary("es");
    const options = { ...DEFAULT_PASSPHRASE_OPTIONS, wordCount: 6, capitalize: true, addNumber: true };
    const expected = 6 * Math.log2(meta.wordCount) + 6 + Math.log2(100);
    expect(passphraseEntropyBits(meta, options)).toBeCloseTo(expected, 6);
    // 5 palabras ES ≈ 65 bits
    const result = await generatePassphrase({ ...DEFAULT_PASSPHRASE_OPTIONS });
    expect(result.entropyBits).toBeGreaterThan(64);
  });

  it("muestreo uniforme aproximado sobre el diccionario (chi² holgado)", async () => {
    const { words } = await loadDictionary("en");
    const n = words.length;
    const buckets = new Array<number>(100).fill(0);
    const samples = 20_000;
    for (let i = 0; i < samples; i++) {
      // wordCount mínimo 3 (regla del generador): se muestrea la primera palabra
      const result = await generatePassphrase({ language: "en", wordCount: 3, separator: "-", capitalize: false, addNumber: false });
      const index = words.indexOf(result.phrase.split("-")[0] as string);
      buckets[Math.floor((index / n) * 100)]! += 1;
    }
    const expected = samples / 100;
    const chi2 = buckets.reduce((acc, c) => acc + (c - expected) ** 2 / expected, 0);
    // df=99; crítico 0.1% ≈ 148 — margen para fluctuaciones.
    expect(chi2).toBeLessThan(200);
  }, 120_000);

  it("rechaza recuentos de palabras fuera de rango", async () => {
    await expect(
      generatePassphrase({ ...DEFAULT_PASSPHRASE_OPTIONS, wordCount: 2 }),
    ).rejects.toThrow(RangeError);
    await expect(
      generatePassphrase({ ...DEFAULT_PASSPHRASE_OPTIONS, wordCount: 11 }),
    ).rejects.toThrow(RangeError);
  });
});
