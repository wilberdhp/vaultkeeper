// F7-02 — Helpers e2e: alta del propietario (setup completo), desbloqueo y
// cálculo TOTP para el segundo factor. Las contraseñas son FICTICIAS y solo
// existen durante la prueba.
import { expect, type Page, type TestInfo } from "@playwright/test";
import { createHmac } from "node:crypto";
import { Client } from "pg";

export const MASTER = "Maestra-e2e-2026-segura";
export const ACCOUNT_PASSWORD = "Cuenta-e2e-2026-login";

/** Resetea la BD de pruebas entre tests (job CI con Postgres dedicado). */
export async function resetDb(): Promise<void> {
  const client = new Client({ connectionString: process.env.E2E_DATABASE_URL ?? process.env.DATABASE_URL });
  await client.connect();
  await client.query(`TRUNCATE TABLE "user", "session", "account", "verification", "Vault", "VaultKey",
    "VaultItem", "Category", "Folder", "Tag", "VaultItemTag", "SecretVersion", "Project",
    "ProjectEnvironment", "EnvVariable", "Device", "SecurityAudit", "Backup" CASCADE`);
  await client.end();
}

export function uniqueEmail(testInfo: TestInfo): string {
  return `e2e-${Date.now()}-${Math.abs(hash(testInfo.title))}@vaultkeeper.test`;
}

function hash(value: string): number {
  let h = 0;
  for (const char of value) h = (h * 31 + char.charCodeAt(0)) | 0;
  return h;
}

/** Alta completa: /setup → formulario → clave de recuperación → /unlock. */
export async function signUp(page: Page, email: string): Promise<void> {
  await page.goto("/setup");
  await expect(page).toHaveURL(/\/setup/);
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').nth(0).fill(ACCOUNT_PASSWORD);
  await page.locator('input[type="password"]').nth(1).fill(MASTER);
  await page.getByRole("button", { name: /Crear propietario y bóveda/ }).click();
  // Paso de recuperación: confirmar guardado offline
  const confirmation = page.getByRole("checkbox");
  await confirmation.check();
  await page.getByRole("button", { name: /Continuar al desbloqueo/ }).click();
  await expect(page).toHaveURL(/\/unlock/);
}

export async function unlock(page: Page, masterPassword: string = MASTER): Promise<void> {
  await page.goto("/unlock");
  await page.getByLabel(/Contraseña maestra|Master password/).fill(masterPassword);
  await page.getByRole("button", { name: /Desbloquear|Unlock/ }).click();
  await expect(page).toHaveURL(/\/dashboard/);
}

export async function logout(page: Page): Promise<void> {
  await page.getByRole("button", { name: /Salir|Cerrar sesión|Sign out/ }).first().click();
  await expect(page).toHaveURL(/\/(login|unlock)/);
}

export async function login(page: Page, email: string, password: string, totpCode?: string): Promise<void> {
  await page.goto("/login");
  await page.locator('input[type="email"]').fill(email);
  await page.locator('input[type="password"]').fill(password);
  if (totpCode !== undefined) {
    await page.getByLabel(/Código TOTP/).fill(totpCode);
  }
  await page.getByRole("button", { name: /Iniciar sesión|Verificar código/ }).click();
  await expect(page).toHaveURL(/\/unlock/);
}

/** TOTP RFC 6238 (HMAC-SHA-1, 30 s) sobre un secreto Base32 — solo para tests. */
export function totpNow(secretBase32: string): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const char of secretBase32.toUpperCase().replace(/[=\s]/g, "")) {
    const index = alphabet.indexOf(char);
    if (index === -1) throw new Error("secreto base32 inválido");
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  const counter = Math.floor(Date.now() / 1000 / 30);
  const counterBytes = Buffer.alloc(8);
  counterBytes.writeBigUInt64BE(BigInt(counter));
  const mac = createHmac("sha1", Buffer.from(bytes)).update(counterBytes).digest();
  const offset = mac[mac.length - 1]! & 0x0f;
  const code =
    ((mac[offset]! & 0x7f) << 24) | ((mac[offset + 1]! & 0xff) << 16) | ((mac[offset + 2]! & 0xff) << 8) | (mac[offset + 3]! & 0xff);
  return String(code % 1_000_000).padStart(6, "0");
}

/** Abre Mi Bóveda y crea un item CREDENTIAL con los datos dados. */
export async function createCredential(page: Page, title: string, username: string, password: string): Promise<void> {
  await page.getByRole("link", { name: /Mi Bóveda|My Vault/ }).click();
  await expect(page).toHaveURL(/\/vault/);
  await page.getByRole("button", { name: /Nuevo registro|New item/ }).click();
  await page.getByLabel(/Título|Title/).fill(title);
  await page.getByLabel(/^Usuario|Username$/).fill(username);
  await page.getByLabel(/^Contraseña|Password$/).fill(password);
  await page.getByRole("button", { name: /Guardar|Save/ }).click();
  await expect(page.getByText(title).first()).toBeVisible();
}
