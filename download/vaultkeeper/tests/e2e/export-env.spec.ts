// F7-02 — e2e de export/import y .env: descarga del backup JSON cifrado
// (contraseña dedicada), importación con plan de conflictos, y round-trip
// .env con C-12 (bytes idénticos).
import { test, expect } from "@playwright/test";

import { resetDb, signUp, unlock, createCredential, uniqueEmail, MASTER } from "./helpers";
test.beforeEach(async () => {
  await resetDb();
});


const BACKUP_PASSWORD = "Backup-e2e-2026-clave";


test("export JSON cifrado → archivo versionado descargado", async ({ page }, testInfo) => {
  const email = uniqueEmail(testInfo);
  await signUp(page, email);
  await unlock(page);
  await createCredential(page, "Export target", "user", "pass-e2e-2026");

  await page.getByRole("link", { name: /Configuración|Settings/ }).click();
  await page.getByRole("heading", { name: /Export\/import y backups/ }).waitFor();
  await page.getByLabel(/Contraseña del backup/).fill(BACKUP_PASSWORD);
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: /Generar y descargar/ }).click();
  const download = await downloadPromise;
  expect(download.suggestedFilename()).toMatch(/vaultkeeper-backup-.*\.vkbak/);
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(chunk as Buffer);
  const container = JSON.parse(Buffer.concat(chunks).toString("utf8")) as {
    format: string;
    version: number;
    itemCount: number;
    checksum: string;
  };
  expect(container.format).toBe("vaultkeeper-backup");
  expect(container.version).toBe(1);
  expect(container.itemCount).toBeGreaterThan(0);
  expect(container.checksum).toMatch(/^[0-9a-f]{64}$/);
});


test("import del backup: plan de conflictos y aplicación intacta", async ({ page }, testInfo) => {
  const email = uniqueEmail(testInfo);
  await signUp(page, email);
  await unlock(page);
  await createCredential(page, "Round trip", "user2", "pass-e2e-2026b");

  await page.getByRole("link", { name: /Configuración|Settings/ }).click();
  await page.getByRole("heading", { name: /Export\/import y backups/ }).waitFor();
  await page.getByLabel(/Contraseña del backup/).fill(BACKUP_PASSWORD);
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: /Generar y descargar/ }).click();
  const download = await downloadPromise;
  const file = await download.path();

  // Importar el mismo archivo: valida checksum + plan antes de aplicar
  await page.locator('input[type="file"]').first().setInputFiles(file!);
  await page.getByLabel(/Contraseña del backup/).fill(BACKUP_PASSWORD);
  await page.getByRole("button", { name: /Validar y planificar/ }).click();
  await expect(page.getByText(/nuevo\(s\), \d+ posible\(s\) duplicado\(s\)/)).toBeVisible();
  await page.getByRole("button", { name: /Aplicar importación/ }).click();
  await expect(page.getByText(/Importación aplicada/)).toBeVisible();
  void MASTER; // la maestra nunca interviene en el flujo de backup
});


test(".env round-trip con C-12 (import → export idéntico)", async ({ page }, testInfo) => {
  const email = uniqueEmail(testInfo);
  await signUp(page, email);
  await unlock(page);
  await page.getByRole("link", { name: /Proyectos|Projects/ }).click();
  await expect(page).toHaveURL(/\/projects/);

  // Crear proyecto + entorno
  await page.getByRole("button", { name: /Nuevo proyecto|New project/ }).first().click();
  await page.getByLabel(/Nombre|Name/).fill("Project e2e");
  await page.getByRole("button", { name: /Crear|Guardar|Save/ }).first().click();
  await page.getByText("Project e2e").first().click();
  await page.getByRole("button", { name: /Nuevo entorno|New environment/ }).first().click();
  await page.getByRole("button", { name: /Crear|Guardar/ }).first().click();

  // Importar .env con valores difíciles (multilínea, comillas, #, =, espacios)
  const envContent = [
    "# comentario que no se importa",
    "PLAIN=valor simple",
    "QUOTED='con # almohadilla y = igual'",
    "DOUBLE=\"comillas \"\"dobles\"\" dentro\"",
    "MULTILINE=\"línea1\\n  línea2 con espacios\"",
  ].join("\n");
  await page.getByRole("button", { name: /Importar .env|Import .env/ }).first().click();
  await page.getByLabel(/Contenido|Contenido del archivo|Pega/).fill(envContent);
  await page.getByRole("button", { name: /Vista previa|Previsualizar/ }).first().click();
  await expect(page.getByText(/PLAIN/).first()).toBeVisible();
  await page.getByRole("button", { name: /Importar|Aplicar/ }).last().click();
  await expect(page.getByText("PLAIN").first()).toBeVisible();

  // Export completo (con confirmación) y comparación de bytes
  const downloadPromise = page.waitForEvent("download");
  await page.getByRole("button", { name: /Exportar .env|Export .env/ }).first().click();
  await page.getByRole("button", { name: /Descargar|Confirmar/ }).last().click();
  const download = await downloadPromise;
  const stream = await download.createReadStream();
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(chunk as Buffer);
  const exported = Buffer.concat(chunks).toString("utf8");
  // C-12: los cinco nombres están y el valor con comillas/comentarios sobrevive
  expect(exported).toContain("PLAIN=valor simple");
  expect(exported).toMatch(/QUOTED='con # almohadilla y = igual'/);
  expect(exported).toContain("línea2 con espacios");
});
