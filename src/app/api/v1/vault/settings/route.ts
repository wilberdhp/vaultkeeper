// F6-01 — Preferencias de la BÓVEDA: autolock y portapapeles. Persisten en
// Vault y se aplican de inmediato (el bundle las porta en VaultMeta; el
// temporizador de autolock y la limpieza del portapapeles las consumen).
import { prisma } from "@/lib/prisma";
import { getAuthenticatedContext } from "@/lib/session";
import { getVaultContext } from "@/lib/vault-server";
import { jsonError, jsonOk, handleRouteError } from "@/lib/security/error-handler";
import { vaultSettingsSchema } from "@/lib/validations/vault";
import { appendAudit } from "@/lib/audit/service";

export const dynamic = "force-dynamic";

export async function PATCH(request: Request): Promise<Response> {
  try {
    const authContext = await getAuthenticatedContext();
    if (!authContext) return jsonError(401, "UNAUTHENTICATED");
    const vaultContext = await getVaultContext(authContext);
    if (!vaultContext) return jsonError(404, "VAULT_NOT_FOUND");

    const body = vaultSettingsSchema.parse(await request.json());
    if (body.autoLockMinutes === undefined && body.clipboardSeconds === undefined) {
      return jsonError(400, "NOTHING_TO_UPDATE");
    }
    await prisma.vault.update({
      where: { id: vaultContext.vault.id },
      data: {
        ...(body.autoLockMinutes !== undefined ? { autoLockMinutes: body.autoLockMinutes } : {}),
        ...(body.clipboardSeconds !== undefined ? { clipboardSeconds: body.clipboardSeconds } : {}),
      },
    });
    await appendAudit({
      userId: authContext.userId,
      action: "SETTINGS_CHANGE",
      targetType: "vault",
      targetId: vaultContext.vault.id,
      meta: {
        ...(body.autoLockMinutes !== undefined ? { autoLockMinutes: body.autoLockMinutes } : {}),
        ...(body.clipboardSeconds !== undefined ? { clipboardSeconds: body.clipboardSeconds } : {}),
      },
    });
    return jsonOk({ ok: true as const });
  } catch (error) {
    return handleRouteError(error);
  }
}
