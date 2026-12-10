// F2-04/07 — Edición (con snapshot de la versión anterior) y borrado lógico
// (papelera 24 h) de registros. Zero-Knowledge: el servidor solo mueve sobres.
import { headers } from "next/headers";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedContext } from "@/lib/session";
import { jsonError, jsonOk, handleRouteError } from "@/lib/security/error-handler";
import { appendAudit } from "@/lib/audit/service";
import { updateItemSchema } from "@/lib/validations/vault";
import { getVaultContext, validateDataEnvelope } from "@/lib/vault-server";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, { params }: RouteParams): Promise<Response> {
  try {
    const authContext = await getAuthenticatedContext();
    if (!authContext) return jsonError(401, "UNAUTHENTICATED");
    const { id } = await params;

    const vaultContext = await getVaultContext(authContext);
    if (!vaultContext) return jsonError(404, "VAULT_NOT_FOUND");

    const existing = await prisma.vaultItem.findFirst({
      where: { id, vaultId: vaultContext.vault.id },
      include: { tags: true },
    });
    if (!existing) return jsonError(404, "ITEM_NOT_FOUND");

    const body = updateItemSchema.parse(await request.json());

    const titleError = validateDataEnvelope(body.titleEnc, vaultContext.vault.id, id, vaultContext.activeKeyId);
    const payloadError = validateDataEnvelope(body.payloadEnc, vaultContext.vault.id, id, vaultContext.activeKeyId);
    if (titleError !== null || payloadError !== null) {
      return jsonError(400, titleError ?? payloadError ?? "ENVELOPE_INVALID");
    }

    if (body.categoryId !== undefined && body.categoryId !== null) {
      const category = await prisma.category.findFirst({ where: { id: body.categoryId, vaultId: vaultContext.vault.id } });
      if (!category) return jsonError(400, "CATEGORY_NOT_FOUND");
    }
    if (body.folderId !== undefined && body.folderId !== null) {
      const folder = await prisma.folder.findFirst({ where: { id: body.folderId, vaultId: vaultContext.vault.id } });
      if (!folder) return jsonError(400, "FOLDER_NOT_FOUND");
    }
    if (body.projectId !== undefined && body.projectId !== null) {
      const project = await prisma.project.findFirst({ where: { id: body.projectId, vaultId: vaultContext.vault.id } });
      if (!project) return jsonError(400, "PROJECT_NOT_FOUND");
    }
    if (body.tagIds.length > 0) {
      const tags = await prisma.tag.findMany({
        where: { id: { in: body.tagIds }, vaultId: vaultContext.vault.id },
        select: { id: true },
      });
      if (tags.length !== body.tagIds.length) return jsonError(400, "TAG_NOT_FOUND");
    }

    const nextVersionNo =
      (await prisma.secretVersion.findFirst({
        where: { vaultItemId: id },
        orderBy: { versionNo: "desc" },
        select: { versionNo: true },
      }))?.versionNo ?? 0;

    await prisma.$transaction(async (tx) => {
      // Snapshot del estado ANTERIOR (sobres intactos: mismo AAD de item).
      await tx.secretVersion.create({
        data: {
          vaultId: vaultContext.vault.id,
          vaultItemId: id,
          parentType: "VAULT_ITEM",
          versionNo: nextVersionNo + 1,
          payloadEnc: existing.payloadEnc,
          titleEnc: existing.titleEnc,
          changeReason: "EDIT",
          keyId: existing.keyId,
        },
      });
      await tx.vaultItem.update({
        where: { id },
        data: {
          titleEnc: JSON.stringify(body.titleEnc),
          payloadEnc: JSON.stringify(body.payloadEnc),
          favorite: body.favorite,
          categoryId: body.categoryId ?? null,
          folderId: body.folderId ?? null,
          projectId: body.projectId ?? null,
          lastPasswordChange: body.lastPasswordChange ? new Date(body.lastPasswordChange) : existing.lastPasswordChange,
          expiresAt: body.expiresAt ? new Date(body.expiresAt) : null,
          tags: { deleteMany: {}, create: body.tagIds.map((tagId) => ({ tagId })) },
        },
      });
    });

    await appendAudit({
      userId: authContext.userId,
      action: "ITEM_UPDATE",
      targetType: "vault_item",
      targetId: id,
      meta: { versionNo: nextVersionNo + 1 },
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
    const { id } = await params;

    const vaultContext = await getVaultContext(authContext);
    if (!vaultContext) return jsonError(404, "VAULT_NOT_FOUND");

    const existing = await prisma.vaultItem.findFirst({
      where: { id, vaultId: vaultContext.vault.id },
    });
    if (!existing) return jsonError(404, "ITEM_NOT_FOUND");

    await prisma.vaultItem.update({
      where: { id },
      data: { deleted: true, deletedAt: new Date() },
    });

    await appendAudit({
      userId: authContext.userId,
      action: "ITEM_DELETE",
      targetType: "vault_item",
      targetId: id,
    });
    return jsonOk({ ok: true as const });
  } catch (error) {
    return handleRouteError(error);
  }
}
