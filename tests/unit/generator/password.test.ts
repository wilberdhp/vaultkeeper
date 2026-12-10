// F2-08 — Pruebas del generador de contraseñas: garantía de conjuntos,
// exclusión de ambiguos, entropía y distribución.
import { describe, expect, it } from "vitest";
import {
  generatePassword,
  passwordEntropyBits,
  selectedCharsets,
  DEFAULT_PASSWORD_OPTIONS,
  PASSWORD_LENGTH_MAX,
} from "@/modules/generator/password";

describe("generador de contraseñas (F2-08)", () => {
  it("garantiza al menos un carácter de cada conjunto seleccionado (200 muestras)", () => {
    for (let i = 0; i < 200; i++) {
      const pw = generatePassword(DEFAULT_PASSWORD_OPTIONS);
      expect(/[a-z]/.test(pw)).toBe(true);
      expect(/[A-Z]/.test(pw)).toBe(true);
      expect(/[0-9]/.test(pw)).toBe(true);
      expect(/[!@#$%^&*()\-_=+[\]{}<>?/.,;:]/.test(pw)).toBe(true);
      expect(pw.length).toBe(20);
    }
  });

  it("excluye ambiguos cuando se pide (200 muestras)", () => {
    const options = { ...DEFAULT_PASSWORD_OPTIONS, excludeAmbiguous: true, length: 64 };
    for (let i = 0; i < 200; i++) {
      const pw = generatePassword(options);
      expect(/[i1Lo0]/.test(pw)).toBe(false);
    }
  });

  it("la entropía coincide con L·log2(|pool|) y crece con la longitud", () => {
    const bits20 = passwordEntropyBits(DEFAULT_PASSWORD_OPTIONS);
    // pool = 26+26+10+26 = 88
    expect(bits20).toBeCloseTo(20 * Math.log2(88), 6);
    const bits40 = passwordEntropyBits({ ...DEFAULT_PASSWORD_OPTIONS, length: 40 });
    expect(bits40).toBeGreaterThan(bits20);
    // sin símbolos: pool menor, entropía menor
    const bitsNoSymbols = passwordEntropyBits({ ...DEFAULT_PASSWORD_OPTIONS, symbols: false });
    expect(bitsNoSymbols).toBeLessThan(bits20);
  });

  it("rechaza opciones imposibles", () => {
    expect(() => generatePassword({ ...DEFAULT_PASSWORD_OPTIONS, lower: false, upper: false, digits: false, symbols: false })).toThrow(RangeError);
    expect(() => generatePassword({ ...DEFAULT_PASSWORD_OPTIONS, length: 2 })).toThrow(RangeError);
    expect(() => generatePassword({ ...DEFAULT_PASSWORD_OPTIONS, length: PASSWORD_LENGTH_MAX + 1 })).toThrow(RangeError);
  });

  it("no produce Math.random-like repetición: 100 contraseñas distintas", () => {
    const seen = new Set<string>();
    for (let i = 0; i < 100; i++) seen.add(generatePassword(DEFAULT_PASSWORD_OPTIONS));
    expect(seen.size).toBe(100);
  });

  it("el pool respeta la exclusión de ambiguos", () => {
    const sets = selectedCharsets({ ...DEFAULT_PASSWORD_OPTIONS, excludeAmbiguous: true });
    for (const set of sets) {
      for (const char of "il1Lo0") {
        expect(set.includes(char)).toBe(false);
      }
    }
  });
});
