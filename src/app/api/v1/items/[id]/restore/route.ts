// F2-04 — Restauración desde la papelera (dentro de las 24 h).
import { prisma } from "@/lib/prisma";
import { getAuthenticatedContext } from "@/lib/session";
import { jsonError, jsonOk, handleRouteError } from "@/lib/security/error-handler";
import { appendAudit } from "@/lib/audit/service";
import { getVaultContext } from "@/lib/vault-server";

export const dynamic = "force-dynamic";

export async function POST(
  _request: Request,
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
    if (!existing.deleted) return jsonError(409, "NOT_DELETED");

    await prisma.vaultItem.update({
      where: { id },
      data: { deleted: false, deletedAt: null },
    });

    await appendAudit({
      userId: authContext.userId,
      action: "ITEM_RESTORE",
      targetType: "vault_item",
      targetId: id,
    });
    return jsonOk({ ok: true as const });
  } catch (error) {
    return handleRouteError(error);
  }
}
