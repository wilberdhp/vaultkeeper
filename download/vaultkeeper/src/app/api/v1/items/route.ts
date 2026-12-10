// F2-04 — Creación de registros (sobres cifrados en el cliente; el servidor
// jamás interpreta contenido). Solo sesión válida.
import { headers } from "next/headers";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedContext } from "@/lib/session";
import { jsonError, jsonOk, handleRouteError } from "@/lib/security/error-handler";
import { clientKey, rateLimit } from "@/lib/security/rate-limit";
import { appendAudit } from "@/lib/audit/service";
import { createItemSchema } from "@/lib/validations/vault";
import { getVaultContext, validateDataEnvelope } from "@/lib/vault-server";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  try {
    const authContext = await getAuthenticatedContext();
    if (!authContext) return jsonError(401, "UNAUTHENTICATED");
    const headerList = await headers();
    const limit = rateLimit(clientKey("/api/v1/items:post", headerList.get("x-forwarded-for")), 60, 60);
    if (!limit.allowed) return jsonError(429, "RATE_LIMITED");

    const vaultContext = await getVaultContext(authContext);
    if (!vaultContext) return jsonError(404, "VAULT_NOT_FOUND");

    const body = createItemSchema.parse(await request.json());

    // Referencias deben pertenecer a la bóveda.
    const invalidRef = await validateReferences(vaultContext.vault.id, body.categoryId, body.folderId, body.projectId, body.tagIds);
    if (invalidRef !== null) return jsonError(400, invalidRef);

    const titleError = validateDataEnvelope(
      body.titleEnc,
      vaultContext.vault.id,
      body.id,
      vaultContext.activeKeyId,
    );
    const payloadError = validateDataEnvelope(
      body.payloadEnc,
      vaultContext.vault.id,
      body.id,
      vaultContext.activeKeyId,
    );
    if (titleError !== null || payloadError !== null) {
      return jsonError(400, titleError ?? payloadError ?? "ENVELOPE_INVALID");
    }

    const exists = await prisma.vaultItem.findUnique({ where: { id: body.id }, select: { id: true } });
    if (exists) return jsonError(409, "ID_ALREADY_EXISTS");

    await prisma.$transaction(async (tx) => {
      await tx.vaultItem.create({
        data: {
          id: body.id,
          vaultId: vaultContext.vault.id,
          itemType: body.itemType,
          titleEnc: JSON.stringify(body.titleEnc),
          payloadEnc: JSON.stringify(body.payloadEnc),
          favorite: body.favorite,
          categoryId: body.categoryId ?? null,
          folderId: body.folderId ?? null,
          projectId: body.projectId ?? null,
          keyId: vaultContext.activeKeyId,
          lastPasswordChange: body.lastPasswordChange ? new Date(body.lastPasswordChange) : null,
          expiresAt: body.expiresAt ? new Date(body.expiresAt) : null,
          tags: { create: body.tagIds.map((tagId) => ({ tagId })) },
        },
      });
    });

    await appendAudit({
      userId: authContext.userId,
      action: "ITEM_CREATE",
      targetType: "vault_item",
      targetId: body.id,
      meta: { itemType: body.itemType },
    });
    return jsonOk({ id: body.id }, 201);
  } catch (error) {
    return handleRouteError(error);
  }
}

async function validateReferences(
  vaultId: string,
  categoryId: string | null | undefined,
  folderId: string | null | undefined,
  projectId: string | null | undefined,
  tagIds: string[],
): Promise<string | null> {
  if (categoryId !== undefined && categoryId !== null) {
    const category = await prisma.category.findFirst({ where: { id: categoryId, vaultId } });
    if (!category) return "CATEGORY_NOT_FOUND";
  }
  if (folderId !== undefined && folderId !== null) {
    const folder = await prisma.folder.findFirst({ where: { id: folderId, vaultId } });
    if (!folder) return "FOLDER_NOT_FOUND";
  }
  if (projectId !== undefined && projectId !== null) {
    const project = await prisma.project.findFirst({ where: { id: projectId, vaultId } });
    if (!project) return "PROJECT_NOT_FOUND";
  }
  if (tagIds.length > 0) {
    const tags = await prisma.tag.findMany({ where: { id: { in: tagIds }, vaultId }, select: { id: true } });
    if (tags.length !== tagIds.length) return "TAG_NOT_FOUND";
  }
  return null;
}
