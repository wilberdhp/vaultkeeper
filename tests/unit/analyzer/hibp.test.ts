// F3-03 — Pruebas de k-anonymity y parseo de respuestas HIBP.
import { describe, expect, it } from "vitest";
import { sha1Hex, prefixOf, suffixOf, parseRangeResponse, lookupCount, validatePrefix } from "@/modules/analyzer/hibp";

describe("HIBP k-anonymity (F3-03)", () => {
  it("SHA-1 vector conocido: «password»", async () => {
    const sha1 = await sha1Hex("password");
    expect(sha1).toBe("5BAA61E4C9B93F3F0682250B6CF8331B7EE68FD8");
  });

  it("prefijo de 5 y sufijo de 35 (solo el prefijo viaja)", async () => {
    const sha1 = await sha1Hex("password");
    expect(prefixOf(sha1)).toBe("5BAA6");
    expect(suffixOf(sha1)).toBe("1E4C9B93F3F0682250B6CF8331B7EE68FD8");
    expect(prefixOf(sha1).length).toBe(5);
    expect(suffixOf(sha1).length).toBe(35);
  });

  it("valida prefijos estrictamente", () => {
    expect(validatePrefix("5BAA6")).toBe(true);
    expect(validatePrefix("5baa6")).toBe(true);
    expect(validatePrefix("5BAA")).toBe(false);
    expect(validatePrefix("5BAA61")).toBe(false);
    expect(validatePrefix("5BAAG")).toBe(false); // G no es hex
    expect(validatePrefix("")).toBe(false);
    expect(validatePrefix("<scrip")).toBe(false);
  });

  it("parsea la respuesta del rango (formato SUFFIX:COUNT, 35 hex)", () => {
    // sufijos de EXACTAMENTE 35 caracteres hex, como devuelve HIBP
    const a = "0089B19A807D9F3A8C6E5F4B2C1D3E4F5A6";
    const b = "1E4C9B93F3F0682250B6CF8331B7EE68FD8";
    expect(a.length).toBe(35);
    expect(b.length).toBe(35);
    const map = parseRangeResponse(`${a}:2\n${b}:3731147\n00XYZ:1\n\n`);
    expect(map.size).toBe(2); // la línea no hex y la vacía se descartan
    expect(map.get(b)).toBe(3731147);
    expect(map.get(a)).toBe(2);
  });

  it("lookupCount devuelve 0 cuando el sufijo no aparece", async () => {
    const sha1 = await sha1Hex("password");
    const response = "AAAAABBBBBCCCCCDDDDDEEEEEFFFFFGGGGG:5\nZZZZZYYYYYXXXXXWWWWWVVVVVUUUUUTTTTT:9";
    expect(lookupCount(sha1, response)).toBe(0);
    // En HIBP la línea lleva solo el sufijo de 35 (sin el prefijo).
    const own = `${suffixOf(sha1)}:3731147\nAAAAABBBBBCCCCCDDDDDEEEEEFFFFFGGGGG:1`;
    expect(lookupCount(sha1, own)).toBe(3731147);
  });

  it("el parseo normaliza a mayúsculas y tolera espacios", () => {
    // dos sufijos DISTINTOS de 35, uno en minúscula con espacios
    const lower = " 0089b19a807d9f3a8c6e5f4b2c1d3e4f5a6:3 \n";
    const upper = "ABCDEABCDEABCDEABCDEABCDEABCDEABCDE:4 ";
    const map = parseRangeResponse(lower + upper);
    expect(map.get("ABCDEABCDEABCDEABCDEABCDEABCDEABCDE")).toBe(4);
    expect(map.get("0089B19A807D9F3A8C6E5F4B2C1D3E4F5A6")).toBe(3);
  });
});
