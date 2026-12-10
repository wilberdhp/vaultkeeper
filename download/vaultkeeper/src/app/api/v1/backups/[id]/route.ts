// F6-05 — Marca de restauración y borrado del registro de un backup.
import { prisma } from "@/lib/prisma";
import { getAuthenticatedContext } from "@/lib/session";
import { getVaultContext } from "@/lib/vault-server";
import { jsonError, jsonOk, handleRouteError } from "@/lib/security/error-handler";
import { appendAudit } from "@/lib/audit/service";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: Promise<{ id: string }>;
}

/** Marca restoredAt tras una restauración verificada en el cliente. */
export async function POST(_request: Request, { params }: RouteParams): Promise<Response> {
  try {
    const authContext = await getAuthenticatedContext();
    if (!authContext) return jsonError(401, "UNAUTHENTICATED");
    const vaultContext = await getVaultContext(authContext);
    if (!vaultContext) return jsonError(404, "VAULT_NOT_FOUND");
    const { id } = await params;
    const backup = await prisma.backup.findFirst({ where: { id, vaultId: vaultContext.vault.id } });
    if (!backup) return jsonError(404, "NOT_FOUND");
    await prisma.backup.update({ where: { id }, data: { restoredAt: new Date() } });
    await appendAudit({
      userId: authContext.userId,
      action: "BACKUP_RESTORE",
      targetType: "backup",
      targetId: id,
      meta: { itemCount: backup.itemCount },
    });
    return jsonOk({ ok: true as const });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function DELETE(_request: Request, { params }: RouteParams): Promise<Response> {
  try {
    const authContext = await getAuthenticatedContext();
    if (!authContext) return jsonError(401, "UNAUTHENTICATED");
    const vaultContext = await getVaultContext(authContext);
    if (!vaultContext) return jsonError(404, "VAULT_NOT_FOUND");
    const { id } = await params;
    const backup = await prisma.backup.findFirst({ where: { id, vaultId: vaultContext.vault.id } });
    if (!backup) return jsonError(404, "NOT_FOUND");
    await prisma.backup.delete({ where: { id } });
    return jsonOk({ ok: true as const });
  } catch (error) {
    return handleRouteError(error);
  }
}
