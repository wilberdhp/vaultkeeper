#!/usr/bin/env node
// F7-03 — Verificación post-deploy de las cabeceras de seguridad (SEC-05).
// Uso: node scripts/check-headers.mjs http://127.0.0.1:3100
// Falla (exit 1) si falta cualquiera de las cabeceras exigidas.
const BASE_URL = process.argv[2] ?? process.env.E2E_BASE_URL ?? "http://127.0.0.1:3000";

const REQUIRED = [
  { name: "x-content-type-options", mustInclude: "nosniff" },
  { name: "referrer-policy", mustInclude: "strict-origin-when-cross-origin" },
  { name: "x-frame-options", mustInclude: "DENY" },
  { name: "permissions-policy", mustInclude: "camera=()" },
  { name: "content-security-policy", mustInclude: "default-src 'self'" },
  { name: "content-security-policy", mustInclude: "frame-ancestors 'none'" },
  { name: "content-security-policy", mustInclude: "object-src 'none'" },
];

const HSTS_REQUIRED = process.env.NODE_ENV === "production" || /https:/.test(BASE_URL);

const response = await fetch(BASE_URL);
const failures = [];
for (const rule of REQUIRED) {
  const value = response.headers.get(rule.name) ?? "";
  if (!value.toLowerCase().includes(rule.mustInclude.toLowerCase())) {
    failures.push(`${rule.name} debe contener «${rule.mustInclude}»; recibido: «${value || "(vacío)"}»`);
  }
}
const hsts = response.headers.get("strict-transport-security") ?? "";
if (HSTS_REQUIRED && !hsts.includes("max-age=")) {
  failures.push(`strict-transport-security debe definir max-age (producción); recibido: «${hsts || "(vacío)"}»`);
}

if (failures.length > 0) {
  console.error(`✗ Cabeceras de seguridad incorrectas en ${BASE_URL}:`);
  for (const failure of failures) console.error(`  - ${failure}`);
  process.exit(1);
}
console.log(`✓ Cabeceras de seguridad correctas (SEC-05) en ${BASE_URL}`);
