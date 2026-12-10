// F2-07 — Restauración de una versión del historial: primero snapshot del
// estado actual (motivo RESTORE), luego se copian los sobres de la versión
// elegida al registro (los sobres conservan el AAD del item original).
import { prisma } from "@/lib/prisma";
import { getAuthenticatedContext } from "@/lib/session";
import { jsonError, jsonOk, handleRouteError } from "@/lib/security/error-handler";
import { appendAudit } from "@/lib/audit/service";
import { restoreVersionSchema } from "@/lib/validations/vault";
import { getVaultContext } from "@/lib/vault-server";

export const dynamic = "force-dynamic";

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
): Promise<Response> {
  try {
    const authContext = await getAuthenticatedContext();
    if (!authContext) return jsonError(401, "UNAUTHENTICATED");
    const { id } = await params;

    const vaultContext = await getVaultContext(authContext);
    if (!vaultContext) return jsonError(404, "VAULT_NOT_FOUND");

    const existing = await prisma.vaultItem.findFirst({
      where: { id, vaultId: vaultContext.vault.id },
    });
    if (!existing) return jsonError(404, "ITEM_NOT_FOUND");

    const { versionId } = restoreVersionSchema.parse(await request.json());
    const version = await prisma.secretVersion.findFirst({
      where: { id: versionId, vaultItemId: id, vaultId: vaultContext.vault.id },
    });
    if (!version) return jsonError(404, "VERSION_NOT_FOUND");

    const nextVersionNo =
      (await prisma.secretVersion.findFirst({
        where: { vaultItemId: id },
        orderBy: { versionNo: "desc" },
        select: { versionNo: true },
      }))?.versionNo ?? 0;

    await prisma.$transaction(async (tx) => {
      // Snapshot del estado actual antes de aplicar la restauración.
      await tx.secretVersion.create({
        data: {
          vaultId: vaultContext.vault.id,
          vaultItemId: id,
          parentType: "VAULT_ITEM",
          versionNo: nextVersionNo + 1,
          payloadEnc: existing.payloadEnc,
          titleEnc: existing.titleEnc,
          changeReason: "RESTORE",
          keyId: existing.keyId,
        },
      });
      await tx.vaultItem.update({
        where: { id },
        data: {
          payloadEnc: version.payloadEnc,
          titleEnc: version.titleEnc ?? existing.titleEnc,
        },
      });
    });

    await appendAudit({
      userId: authContext.userId,
      action: "ITEM_VERSION_RESTORE",
      targetType: "vault_item",
      targetId: id,
      meta: { restoredVersionNo: version.versionNo },
    });
    return jsonOk({ ok: true as const });
  } catch (error) {
    return handleRouteError(error);
  }
}
