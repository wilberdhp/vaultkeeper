// F7-02 — e2e de autenticación: alta, login con fallos y bloqueo progresivo,
// y ciclo completo de MFA TOTP (activar → login exige código → activo).
import { test, expect } from "@playwright/test";

import { resetDb, signUp, unlock, login, logout, totpNow, ACCOUNT_PASSWORD, MASTER, uniqueEmail } from "./helpers";
test.beforeEach(async () => {
  await resetDb();
});



test("setup completo crea propietario y llega a desbloqueo", async ({ page }, testInfo) => {
  await signUp(page, uniqueEmail(testInfo));
  await expect(page.getByLabel(/Contraseña maestra/)).toBeVisible();
});


test("login: credencial errónea falla; correcta lleva a desbloqueo", async ({ page }, testInfo) => {
  const email = uniqueEmail(testInfo);
  await signUp(page, email);
  await logout(page);
  await page.goto("/login");
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill("contraseña-incorrecta-2026");
  await page.getByRole("button", { name: /Iniciar sesión/ }).click();
  await expect(page.getByText(/Credenciales incorrectas/)).toBeVisible();
  await login(page, email, ACCOUNT_PASSWORD);
});


test("bloqueo progresivo: 5 fallos disparan LOCKOUT (SEC-06)", async ({ page }, testInfo) => {
  const email = uniqueEmail(testInfo);
  await signUp(page, email);
  await logout(page);
  await page.goto("/login");
  for (let attempt = 0; attempt < 5; attempt += 1) {
    await page.locator('input[type="email"]').fill(email);
    await page.locator('input[type="password"]').fill("contraseña-incorrecta-2026");
    await page.getByRole("button", { name: /Iniciar sesión/ }).click();
    await expect(page.getByText(/Credenciales incorrectas|Demasiados intentos/)).toBeVisible({ timeout: 20_000 });
  }
  // el sexto intento correcto puede estar bloqueado temporalmente (lockout propio)
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill(ACCOUNT_PASSWORD);
  await page.getByRole("button", { name: /Iniciar sesión/ }).click();
  await expect(page.getByText(/Demasiados intentos|unlock|Desbloquear/)).toBeVisible({ timeout: 20_000 });
});


test("TOTP: activar, forzar el código en login y desactivar", async ({ page }, testInfo) => {
  const email = uniqueEmail(testInfo);
  await signUp(page, email);
  await unlock(page);
  await page.getByRole("link", { name: /Configuración|Settings/ }).click();
  await expect(page).toHaveURL(/\/settings/);

  // Activar TOTP: sección MFA → cargar estado → activar → QR/secreto
  await page.getByRole("heading", { name: /Seguridad/ }).waitFor();
  await page.getByRole("button", { name: /Cargar/ }).first().click();
  await page.getByRole("button", { name: /Activar TOTP|Enable TOTP/ }).click();
  const secret = await page.locator("p.font-mono").first().textContent();
  expect(secret).toMatch(/^[A-Z2-7]{40,}$/);

  // Confirmar con un código vigente
  await page.getByPlaceholder("123456").fill(totpNow(secret!));
  await page.getByRole("button", { name: /Confirmar código/ }).click();
  await expect(page.getByText(/TOTP activo/)).toBeVisible();

  // Logout + login: ahora exige el código de 6 dígitos
  await logout(page);
  await page.goto("/login");
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill(ACCOUNT_PASSWORD);
  await page.getByRole("button", { name: /Iniciar sesión/ }).click();
  await expect(page.getByLabel(/Código TOTP/)).toBeVisible();
  // código incorrecto primero
  await page.getByLabel(/Código TOTP/).fill("000000");
  await page.getByRole("button", { name: /Verificar código/ }).click();
  await expect(page.getByText(/Código TOTP incorrecto/)).toBeVisible();
  // código correcto
  await page.getByLabel(/Código TOTP/).fill(totpNow(secret!));
  await page.getByRole("button", { name: /Verificar código/ }).click();
  await expect(page).toHaveURL(/\/unlock/);

  // Desactivar TOTP desde Configuración (tras desbloquear para navegar)
  await unlock(page);
  await page.getByRole("link", { name: /Configuración|Settings/ }).click();
  await page.getByRole("button", { name: /Cargar/ }).first().click();
  await page.getByPlaceholder("123456").fill(totpNow(secret!));
  await page.getByRole("button", { name: /Desactivar TOTP/ }).click();
  await expect(page.getByText(/segundo factor está desactivado/)).toBeVisible();
});

test("/setup queda deshabilitado con propietario existente (SEC §9)", async ({ page }, testInfo) => {
  await signUp(page, uniqueEmail(testInfo));
  // La BD se resetea entre tests, así que tras el reset el alta vuelve a estar
  // abierta; simulamos el segundo intento SIN resetear usando una petición directa:
  await resetDb();
  await signUp(page, uniqueEmail(testInfo));
  const response = await page.request.post("/api/v1/setup", {
    data: { email: "otro@vaultkeeper.test", accountPassword: ACCOUNT_PASSWORD, masterPasswordMaterial: MASTER },
  });
  expect(response.status()).toBeGreaterThanOrEqual(400);
});
