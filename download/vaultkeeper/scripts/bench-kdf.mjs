// Benchmark de Argon2id para documentar los parámetros de Fase 1 (F1-10,
// CRYPTOGRAPHY.md §10). Uso: node scripts/bench-kdf.mjs
// Nota: mide el coste en Node/WASM en esta máquina; en navegador el orden de
// magnitud es comparable pero puede variar. Documenta el resultado en docs.
import { argon2id } from "hash-wasm";
import { randomBytes } from "node:crypto";

const CASES = [
  { label: "baseline v1 (m=46 MiB, t=1, p=1)", m: 47104, t: 1, p: 1 },
  { label: "alternativa RFC 9106 (m=64 MiB, t=3, p=1)", m: 65536, t: 3, p: 1 },
];

const password = randomBytes(24).toString("base64");
const salt = randomBytes(16);

for (const c of CASES) {
  // calentamiento
  await argon2id({
    password,
    salt,
    iterations: c.t,
    parallelism: c.p,
    memorySize: c.m,
    hashLength: 32,
    outputType: "binary",
  });
  const runs = 3;
  const times = [];
  for (let i = 0; i < runs; i++) {
    const start = performance.now();
    await argon2id({
      password,
      salt,
      iterations: c.t,
      parallelism: c.p,
      memorySize: c.m,
      hashLength: 32,
      outputType: "binary",
    });
    times.push(performance.now() - start);
  }
  const avg = times.reduce((a, b) => a + b, 0) / times.length;
  console.log(`${c.label}: media ${avg.toFixed(0)} ms (runs: ${times.map((t) => t.toFixed(0)).join(", ")})`);
}
console.log("\nObjetivo: ~250–500 ms por derivación (CRYPTOGRAPHY.md §10).");
