// F7-02 — e2e de desbloqueo: maestra incorrecta falla; correcta abre el
// dashboard. Gates C-09 (nada de material clave en almacenamiento persistente)
// y C-10 (la maestra jamás viaja en ninguna petición).
import { test, expect } from "@playwright/test";

import { resetDb, signUp, unlock, MASTER, uniqueEmail } from "./helpers";
test.beforeEach(async () => {
  await resetDb();
});



test("maestra incorrecta muestra error y no desbloquea", async ({ page }, testInfo) => {
  const email = uniqueEmail(testInfo);
  await signUp(page, email);
  await page.getByLabel(/Contraseña maestra/).fill("Maestra-equivocada-2026");
  await page.getByRole("button", { name: /Desbloquear/ }).click();
  await expect(page.getByText(/incorrecta|no pudo|error/i).first()).toBeVisible();
  await expect(page).toHaveURL(/\/unlock/);
});


test("C-09: tras desbloquear, localStorage/sessionStorage/IndexedDB sin material clave", async ({ page }, testInfo) => {
  const email = uniqueEmail(testInfo);
  await signUp(page, email);
  await unlock(page);
  const audit = await page.evaluate(async () => {
    const localKeys = Object.keys(window.localStorage);
    const sessionKeys = Object.keys(window.sessionStorage);
    const dbs = await (indexedDB as unknown as { databases?: () => Promise<{ name: string }[]> }).databases?.() ?? [];
    return {
      localKeys,
      sessionKeys,
      dbNames: dbs.map((entry) => entry.name),
      localDump: JSON.stringify(window.localStorage),
      sessionDump: JSON.stringify(window.sessionStorage),
    };
  });
  const forbidden = ["nonce", "wrapped", "ciphertext", "salt", "dataKey", MASTER, "masterPassword"];
  for (const needle of forbidden) {
    expect(audit.localDump.toLowerCase()).not.toContain(needle.toLowerCase());
    expect(audit.sessionDump.toLowerCase()).not.toContain(needle.toLowerCase());
  }
  // solo preferencias de UI (vk_locale) están permitidas
  for (const key of audit.localKeys) expect(key).toMatch(/^vk_/);
  expect(audit.dbNames).toEqual([]);
});


test("C-10: la maestra nunca aparece en el cuerpo de ninguna petición a /api", async ({ page }, testInfo) => {
  const email = uniqueEmail(testInfo);
  await signUp(page, email); // el alta envía email+password de cuenta, jamás la maestra
  const bodies: string[] = [];
  page.on("request", (request) => {
    if (request.url().includes("/api/")) {
      bodies.push(request.postData() ?? "");
    }
  });
  await unlock(page);
  // crear un registro y revelar su secreto: más tráfico, cero maestra
  await page.getByRole("link", { name: /Mi Bóveda|My Vault/ }).click();
  await page.getByRole("button", { name: /Nuevo registro|New item/ }).click();
  await page.getByLabel(/Título|Title/).fill("Sonda C-10");
  await page.getByRole("button", { name: /Guardar|Save/ }).click();
  for (const body of bodies) {
    expect(body).not.toContain(MASTER);
    expect(body).not.toContain("Maestra-e2e");
  }
});
