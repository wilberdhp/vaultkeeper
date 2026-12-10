// F3-02 — Pruebas de humanización de tiempos y simulador de fuerza bruta.
import { describe, expect, it } from "vitest";
import {
  humanizeSeconds,
  bruteForceEntropy,
  bruteForceSeconds,
  SCENARIOS,
} from "@/modules/analyzer/crack-times";

describe("humanizeSeconds", () => {
  it("selecciona la unidad legible correcta", () => {
    expect(humanizeSeconds(0.5).unit).toBe("instant");
    expect(humanizeSeconds(30).unit).toBe("seconds");
    expect(humanizeSeconds(90).unit).toBe("minutes");
    expect(humanizeSeconds(3600 * 5).unit).toBe("hours");
    expect(humanizeSeconds(86400 * 10).unit).toBe("days");
    expect(humanizeSeconds(86400 * 60).unit).toBe("months");
    expect(humanizeSeconds(86400 * 365 * 3).unit).toBe("years");
    expect(humanizeSeconds(86400 * 365 * 300).unit).toBe("centuries");
  });

  it("los valores son coherentes con la unidad", () => {
    const { unit, value } = humanizeSeconds(7200); // 2 horas
    expect(unit).toBe("hours");
    expect(value).toBeCloseTo(2, 6);
  });
});

describe("fuerza bruta (F3-02)", () => {
  it("entropía = L·log2(|alfabeto|)", () => {
    expect(bruteForceEntropy(88, 20)).toBeCloseTo(20 * Math.log2(88), 6);
    expect(bruteForceEntropy(62, 12)).toBeCloseTo(12 * Math.log2(62), 6);
    expect(bruteForceEntropy(88, 0)).toBe(0);
    expect(bruteForceEntropy(1, 10)).toBe(0); // alfabeto de 1 símbolo: sin entropía
  });

  it("escenarios estándar de zxcvbn (tasas correctas)", () => {
    expect(SCENARIOS.find((s) => s.key === "onlineThrottling100PerHour")!.guessesPerSecond).toBeCloseTo(100 / 3600, 10);
    expect(SCENARIOS.find((s) => s.key === "onlineNoThrottling10PerSecond")!.guessesPerSecond).toBe(10);
    expect(SCENARIOS.find((s) => s.key === "offlineSlowHashing1e4PerSecond")!.guessesPerSecond).toBe(1e4);
    expect(SCENARIOS.find((s) => s.key === "offlineFastHashing1e10PerSecond")!.guessesPerSecond).toBe(1e10);
  });

  it("el tiempo crece con la longitud y el alfabeto, y decrece con la tasa", () => {
    const base = bruteForceSeconds(88, 10, 1e10);
    expect(bruteForceSeconds(88, 12, 1e10)).toBeGreaterThan(base);
    expect(bruteForceSeconds(128, 10, 1e10)).toBeGreaterThan(base);
    expect(bruteForceSeconds(88, 10, 1e12)).toBeLessThan(base);
  });

  it("2^128 conjeturas a 10^10/s ≈ 3,4·10^28 segundos (no infinito, no NaN)", () => {
    const seconds = bruteForceSeconds(2, 128, 1e10); // 2^128 conjeturas
    expect(Number.isFinite(seconds)).toBe(true);
    expect(seconds).toBeGreaterThan(1e28);
    expect(seconds).toBeLessThan(4e28);
  });
});
