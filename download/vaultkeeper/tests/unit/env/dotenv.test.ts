// C-12 — Gate del codec dotenv: round-trip íntegro (criterio F5-03),
// detección de duplicadas/vacías/inválidas (F5-04) y plantilla sin valores
// (F5-05). Sin interpolación ni ejecución: el texto es dato, nunca código.
import { describe, expect, it } from "vitest";
import { parseEnvFile, serializeEnvFile } from "@/modules/env/dotenv";

describe("parseEnvFile (F5-04)", () => {
  it("parsea líneas simples, comentarios y líneas en blanco", () => {
    const result = parseEnvFile("# comentario\n\nDB_HOST=localhost\nPORT=5432\n");
    expect(result.valid.map((v) => `${v.name}=${v.value}`)).toEqual(["DB_HOST=localhost", "PORT=5432"]);
    expect(result.invalid).toHaveLength(0);
  });

  it("detecta inválidas: sin separador y nombre ilegal", () => {
    const result = parseEnvFile("SIN_IGUAL\n1MALA=x\nBUENA=y\n");
    expect(result.invalid).toEqual([
      { line: 1, reason: "noSeparator" },
      { line: 2, reason: "badName" },
    ]);
    expect(result.valid.map((v) => v.name)).toEqual(["BUENA"]);
  });

  it("detecta duplicadas y vacías", () => {
    const result = parseEnvFile("A=1\nA=2\nB=\n");
    expect(result.duplicates).toEqual(["A"]);
    expect(result.empty).toEqual(["B"]);
    expect(result.valid).toHaveLength(3);
  });

  it("no ejecuta ni interpola: $(cmd), ${VAR} y backticks quedan literales", () => {
    const result = parseEnvFile('EVIL=$(rm -rf /)\nREF=${OTHER}\nBT=`whoami`\n');
    expect(result.valid.map((v) => v.value)).toEqual(["$(rm -rf /)", "${OTHER}", "`whoami`"]);
  });

  it("soporta multilínea y escapes en comillas dobles", () => {
    const result = parseEnvFile('MULTI="línea1\\nlínea2"\nQUOTES="dice \\"hola\\""\n');
    expect(result.valid[0]!.value).toBe("línea1\nlínea2");
    expect(result.valid[1]!.value).toBe('dice "hola"');
  });

  it("comillas simples mantienen todo crudo (sin escapes)", () => {
    const result = parseEnvFile("RAW='a\\nb ${X}'\n");
    expect(result.valid[0]!.value).toBe("a\\nb ${X}");
  });

  it("un valor sin comillas conserva = y # interno, y corta en # con espacio", () => {
    const result = parseEnvFile("URL=http://x?a=1&b=2#frag\nTEXT=a # solo comentario\n");
    expect(result.valid[0]!.value).toBe("http://x?a=1&b=2#frag");
    expect(result.valid[1]!.value).toBe("a");
  });

  it("soporta prefijo export y \\r\\n", () => {
    const result = parseEnvFile("export A=1\r\nB=2\r\n");
    expect(result.valid.map((v) => v.name)).toEqual(["A", "B"]);
  });
});

describe("serializeEnvFile + round-trip (C-12)", () => {
  const cases = [
    { name: "PLAIN", value: "simple" },
    { name: "CON_ESPACIOS", value: "hola mundo" },
    { name: "CON_NUMERAL", value: "a#b" },
    { name: "MULTILINEA", value: "l1\nl2\nl3" },
    { name: "COMILLAS", value: 'dice "hola" y \'adiós\'' },
    { name: "VACIO", value: "" },
    { name: "BARREDAS", value: "C:\\ruta\\server" },
    { name: "INTERPOL", value: "${OTRA} $(cmd) `x`" },
    { name: "IGUAL", value: "a=b" },
    { name: "COMENTARIO", value: "x #y" },
  ];

  it("round-trip íntegro para valores especiales", () => {
    const serialized = serializeEnvFile(cases);
    const parsed = parseEnvFile(serialized);
    expect(parsed.invalid).toHaveLength(0);
    expect(parsed.duplicates).toHaveLength(0);
    for (const original of cases) {
      const parsedVar = parsed.valid.find((v) => v.name === original.name);
      expect(parsedVar, original.name).toBeDefined();
      expect(parsedVar!.value).toBe(original.value);
    }
  });

  it("la plantilla solo contiene nombres con valor vacío (F5-05)", () => {
    const template = serializeEnvFile(cases, true);
    expect(template).not.toContain("simple");
    const parsed = parseEnvFile(template);
    expect(parsed.valid.map((v) => v.name)).toEqual(cases.map((c) => c.name));
    expect(parsed.empty).toEqual(cases.map((c) => c.name));
  });

  it("round-trip desde valores reales de variables del entorno", () => {
    const serialized = serializeEnvFile([
      { name: "A", value: "1" },
      { name: "B", value: "dos palabras #aquí" },
    ]);
    const parsed = parseEnvFile(serialized);
    expect(parsed.valid[1]!.value).toBe("dos palabras #aquí");
  });
});
