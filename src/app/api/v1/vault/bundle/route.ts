// F2 — Bundle de desbloqueo (ADR-05): una sola petición con claves envueltas,
// items, categorías, carpetas, etiquetas y versiones (solo sesión válida).
// Antes de servir, purga la papelera >24 h (SEC: ciclo de vida del borrado).
import { prisma } from "@/lib/prisma";
import { getAuthenticatedContext } from "@/lib/session";
import { jsonError, jsonOk, handleRouteError } from "@/lib/security/error-handler";
import type { VaultBundle, VaultKeyDto } from "@/types/vault";
import type { KdfParams } from "@/modules/crypto/kdf";

export const dynamic = "force-dynamic";

const TRASH_RETENTION_MS = 24 * 60 * 60 * 1000;

export async function GET(): Promise<Response> {
  try {
    const authContext = await getAuthenticatedContext();
    if (!authContext) return jsonError(401, "UNAUTHENTICATED");

    // Purga oportunista de la papelera (>24 h). El borrado duro en cascada
    // elimina también sus versiones (onDelete: Cascade).
    await prisma.vaultItem.deleteMany({
      where: {
        deleted: true,
        deletedAt: { lt: new Date(Date.now() - TRASH_RETENTION_MS) },
        vault: { userId: authContext.userId },
      },
    });

    const vault = await prisma.vault.findUnique({
      where: { userId: authContext.userId },
      include: {
        keys: { where: { status: "ACTIVE" }, orderBy: { createdAt: "asc" } },
        items: { include: { tags: { include: { tag: true } } }, orderBy: { updatedAt: "desc" } },
        categories: { orderBy: { sortOrder: "asc" } },
        folders: { orderBy: { createdAt: "asc" } },
        tags: { orderBy: { nameEnc: "asc" } },
        projects: { orderBy: { createdAt: "asc" } },
        versions: { orderBy: { createdAt: "desc" } },
      },
    });
    if (!vault) return jsonError(404, "VAULT_NOT_FOUND");

    const keys: VaultKeyDto[] = vault.keys.map((key) => ({
      keyId: key.keyId,
      keyType: key.keyType,
      status: key.status,
      wrapped: key.wrapped,
      kdfParams: key.kdfParams as unknown as KdfParams,
      createdAt: key.createdAt.toISOString(),
    }));

    const bundle: VaultBundle = {
      vault: {
        vaultId: vault.id,
        cryptoVersion: vault.cryptoVersion,
        autoLockMinutes: vault.autoLockMinutes,
        clipboardSeconds: vault.clipboardSeconds,
      },
      keys,
      items: vault.items.map((item) => ({
        id: item.id,
        itemType: item.itemType,
        titleEnc: item.titleEnc,
        payloadEnc: item.payloadEnc,
        favorite: item.favorite,
        categoryId: item.categoryId,
        folderId: item.folderId,
        projectId: item.projectId,
        tagIds: item.tags.map((join) => join.tagId),
        keyId: item.keyId,
        lastPasswordChange: item.lastPasswordChange?.toISOString() ?? null,
        expiresAt: item.expiresAt?.toISOString() ?? null,
        createdAt: item.createdAt.toISOString(),
        updatedAt: item.updatedAt.toISOString(),
        deleted: item.deleted,
        deletedAt: item.deletedAt?.toISOString() ?? null,
      })),
      categories: vault.categories.map((category) => ({
        id: category.id,
        systemKey: category.systemKey,
        nameEnc: category.nameEnc,
        sortOrder: category.sortOrder,
      })),
      folders: vault.folders.map((folder) => ({
        id: folder.id,
        nameEnc: folder.nameEnc,
        createdAt: folder.createdAt.toISOString(),
      })),
      tags: vault.tags.map((tag) => ({
        id: tag.id,
        nameEnc: tag.nameEnc,
        color: tag.color,
      })),
      versions: vault.versions.map((version) => ({
        id: version.id,
        vaultItemId: version.vaultItemId ?? "",
        versionNo: version.versionNo,
        changeReason: version.changeReason,
        titleEnc: version.titleEnc,
        payloadEnc: version.payloadEnc,
        keyId: version.keyId,
        createdAt: version.createdAt.toISOString(),
      })),
      projects: vault.projects.map((project) => ({
        id: project.id,
        nameEnc: project.nameEnc,
        createdAt: project.createdAt.toISOString(),
      })),
      envVars: [],
    };
    return jsonOk(bundle);
  } catch (error) {
    return handleRouteError(error);
  }
}
