// F7-02 — e2e de CRUD de Mi Bóveda: crear, revelar/verificar contenido,
// editar, eliminar a papelera y restaurar.
import { test, expect } from "@playwright/test";

import { resetDb, signUp, unlock, createCredential, uniqueEmail } from "./helpers";
test.beforeEach(async () => {
  await resetDb();
});



test("crear → revelar → editar → eliminar → restaurar", async ({ page }, testInfo) => {
  const email = uniqueEmail(testInfo);
  await signUp(page, email);
  await unlock(page);
  await createCredential(page, "GitHub e2e", "ada-e2e", "Secreto-e2e-2026");

  // Revelar el secreto en el visor (audita SECRET_REVEALED)
  await page.getByText("GitHub e2e").first().click();
  await page.getByRole("button", { name: /Mostrar|Reveal/ }).first().click();
  await expect(page.getByText("Secreto-e2e-2026")).toBeVisible();

  // Editar la contraseña
  await page.getByRole("button", { name: /Editar|Edit/ }).first().click();
  await page.getByLabel(/^Contraseña|Password$/).fill("Secreto-e2e-2027");
  await page.getByRole("button", { name: /Guardar|Save/ }).click();
  await page.getByRole("button", { name: /Mostrar|Reveal/ }).first().click();
  await expect(page.getByText("Secreto-e2e-2027")).toBeVisible();

  // Eliminar → papelera → restaurar
  await page.getByRole("button", { name: /Eliminar|Delete/ }).first().click();
  await page.getByRole("button", { name: /Confirmar|Eliminar definitivamente|Sí,/ }).first().click();
  await expect(page.getByText("GitHub e2e")).not.toBeVisible();
  await page.getByRole("button", { name: /Papelera|Trash/ }).first().click();
  await page.getByText("GitHub e2e").first().click();
  await page.getByRole("button", { name: /Restaurar/ }).first().click();
  await expect(page.getByText("GitHub e2e").first()).toBeVisible();
});
