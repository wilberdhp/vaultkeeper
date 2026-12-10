import { defineConfig } from "@playwright/test";

// F7-02 — Configuración e2e. En CI el servidor ya está construido y arrancado
// (job `e2e` con Postgres); en local se puede usar E2E_START_SERVER=1 para que
// Playwright lo levante. Base URL configurable con E2E_BASE_URL.
const baseURL = process.env.E2E_BASE_URL ?? "http://127.0.0.1:3000";

export default defineConfig({
  testDir: "./tests/e2e",
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false, // un solo propietario por BD de pruebas: sin paralelismo
  workers: 1,
  retries: process.env.CI === "1" ? 1 : 0,
  reporter: process.env.CI === "1" ? [["list"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL,
    locale: "es-ES",
    trace: "retain-on-failure",
  },
  webServer: process.env.E2E_START_SERVER === "1"
    ? {
        command: "npm run start",
        url: baseURL,
        reuseExistingServer: true,
        timeout: 120_000,
        env: {
          ...process.env,
          NODE_ENV: "production",
          DATABASE_URL: process.env.E2E_DATABASE_URL ?? process.env.DATABASE_URL ?? "",
        },
      }
    : undefined,
});
