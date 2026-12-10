// F3-01 — Pruebas del analizador zxcvbn local (expectativas medidas, no
// asumidas: zxcvbn-ts v3 puntúa distinto al zxcvbn original en algunos casos).
import { describe, expect, it, vi } from "vitest";
import { analyzePassword } from "@/modules/analyzer/zxcvbn";
import { loadDictionary } from "@/modules/generator/passphrase";

describe("analizador local (F3-01)", () => {
  it("contraseñas del top mundial puntúan 0", async () => {
    for (const pw of ["123456", "password123"]) {
      const result = await analyzePassword(pw);
      expect(result.score).toBe(0);
    }
  });

  it("una cadena aleatoria larga puntúa 4", async () => {
    const result = await analyzePassword("9xK#p2Lm!vQz8^RtWq4b");
    expect(result.score).toBe(4);
    expect(result.guessesLog10).toBeGreaterThan(15);
  });

  it("una repetición simple produce aviso y sugerencias con claves mapeables", async () => {
    const result = await analyzePassword("aaaaaa");
    expect(result.score).toBeLessThanOrEqual(1);
    expect(result.warningKey).toBe("simpleRepeat");
    expect(result.suggestionKeys.length).toBeGreaterThan(0);
    for (const key of result.suggestionKeys) {
      expect(key).toMatch(/^[a-zA-Z]+$/); // claves crudas → i18n fb.suggestion.*
    }
  });

  it("los tiempos de craqueo de los 4 escenarios están presentes y ordenados", async () => {
    const result = await analyzePassword("Correcta-Caballo-Bateria-Torsk-42");
    const times = result.crackTimesSeconds;
    expect(times.onlineThrottling100PerHour).toBeGreaterThan(times.onlineNoThrottling10PerSecond);
    expect(times.onlineNoThrottling10PerSecond).toBeGreaterThan(times.offlineSlowHashing1e4PerSecond);
    expect(times.offlineSlowHashing1e4PerSecond).toBeGreaterThan(times.offlineFastHashing1e10PerSecond);
  });

  it("el diccionario español vendido reduce drásticamente las conjeturas", async () => {
    // Tres palabras reales del diccionario ES (F2-09) concatenadas.
    const { words } = await loadDictionary("es");
    const phrase = `${words[100]!}${words[7000]!}${words[4000]!}`;
    const phraseResult = await analyzePassword(phrase);
    // Cadena de letras de la misma longitud sin palabras reconocibles.
    const sameLength = "xqzkjwvphbttlrncmqzao".slice(0, phrase.length).padEnd(phrase.length, "q");
    const randomResult = await analyzePassword(sameLength);
    // Con matching de diccionario las conjeturas caen varios órdenes de magnitud.
    expect(phraseResult.guessesLog10).toBeLessThan(randomResult.guessesLog10 - 5);
  });

  it("el análisis no hace peticiones de red (todo local)", async () => {
    // Guard: si alguien añade fetch al analizador, este test lo detecta.
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockRejectedValue(new Error("no network"));
    await analyzePassword("cualquier-cosa-local");
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});
