// F2-09 — Construcción reproducible de los diccionarios de passphrase.
// Fuentes reales y verificadas (nunca inventadas):
//  - EN: EFF Large Wordlist (https://www.eff.org/dice), 7776 palabras, CC-BY
//    según la propia EFF.
//  - ES: diceware (ulif/diceware), wordlist_es.txt, 8192 palabras (2^13).
//    Fuente: https://github.com/ulif/diceware — el repositorio es GPL-3.0;
//    se cita la atribución completa en el JSON y en docs/CRYPTOGRAPHY.md.
// Uso: node scripts/build-dictionaries.mjs
// El script falla SI el recuento deduplicado queda por debajo de 7776 (umbral
// del encargo: 2^12.98 bits mínimo por palabra).
import { writeFileSync, mkdirSync, readFileSync, existsSync } from "node:fs";
import dns from "node:dns";

// Algunos entornos (sandbox/CI) no enrutan IPv6: preferir IPv4 en fetch.
dns.setDefaultResultOrder("ipv4first");

// Uso alternativo con fuentes locales ya descargadas:
//   node scripts/build-dictionaries.mjs /ruta/eff_en.txt /ruta/es.txt
const LOCAL_OVERRIDE = process.argv.slice(2);

const SOURCES = [
  {
    lang: "en",
    name: "EFF Large Wordlist (English)",
    url: "https://www.eff.org/files/2016/07/18/eff_large_wordlist.txt",
    license: "CC-BY (según eff.org/dice)",
    diceFormat: true, // líneas "índice\tpalabra"
  },
  {
    lang: "es",
    name: "Diceware español (ulif/diceware)",
    url: "https://raw.githubusercontent.com/ulif/diceware/master/diceware/wordlists/wordlist_es.txt",
    license: "GPL-3.0 (repositorio fuente; atribución obligatoria)",
    diceFormat: false, // una palabra por línea
  },
];

const MIN_WORDS = 7776;

function sanitizeWord(raw) {
  const word = raw.trim().toLowerCase();
  // guion interno permitido (t-shirt, yo-yo); sin espacios ni símbolos.
  if (!/^[a-záéíóúüñ]+(-[a-záéíóúüñ]+)?$/.test(word) || word.length < 2 || word.length > 18) return null;
  return word;
}

for (const [index, source] of SOURCES.entries()) {
  let text;
  const localPath = LOCAL_OVERRIDE[index];
  if (localPath && existsSync(localPath)) {
    text = readFileSync(localPath, "utf8");
  } else {
    const response = await fetch(source.url);
    if (!response.ok) throw new Error(`fallo al descargar ${source.url}: HTTP ${response.status}`);
    text = await response.text();
  }
  const lines = text.split(/\r?\n/);
  const words = new Set();
  for (const line of lines) {
    const raw = source.diceFormat ? line.split("\t")[1] : line;
    if (!raw) continue;
    const word = sanitizeWord(raw);
    if (word !== null) words.add(word);
  }
  const list = [...words].sort((a, b) => a.localeCompare(b, source.lang));
  if (list.length < MIN_WORDS) {
    throw new Error(
      `diccionario ${source.lang}: ${list.length} palabras tras deduplicar (< ${MIN_WORDS}) — NO cumple el criterio F2-09`,
    );
  }
  const bitsPerWord = Math.log2(list.length);
  const payload = {
    language: source.lang,
    name: source.name,
    sourceUrl: source.url,
    license: source.license,
    wordCount: list.length,
    bitsPerWord: Number(bitsPerWord.toFixed(4)),
    generatedAt: new Date().toISOString(),
    words: list,
  };
  const outDir = new URL("../src/modules/generator/dictionaries/", import.meta.url);
  mkdirSync(outDir, { recursive: true });
  const outPath = new URL(`./${source.lang}.json`, outDir);
  writeFileSync(outPath, JSON.stringify(payload, null, 0), "utf8");
  console.log(`${source.lang}: ${list.length} palabras (${bitsPerWord.toFixed(2)} bits/palabra) → ${outPath.pathname}`);
}
console.log("OK — umbral ≥ 7776 palabras cumplido en todos los idiomas.");
