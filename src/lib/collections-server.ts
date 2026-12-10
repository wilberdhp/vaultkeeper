// F2-10 — Lógica compartida de categorías/carpetas/etiquetas/proyectos en el
// servidor. Reglas: categorías de sistema protegidas; no-vacío al eliminar (SEC-13/A2).
import { prisma } from "@/lib/prisma";
import type { AuthenticatedContext } from "@/lib/session";
import { getVaultContext, validateDataEnvelope } from "@/lib/vault-server";
import { aadForItem } from "@/modules/crypto/aad";
import type { Envelope } from "@/modules/crypto/envelope";

export type CollectionKind = "categories" | "folders" | "tags" | "projects";

export const COLLECTION_PREFIX: Record<CollectionKind, string> = {
  categories: "cat",
  folders: "folder",
  tags: "tag",
  projects: "proj",
};

export interface CollectionResult {
  error?: { status: number; code: string };
  ok?: { id?: string };
}

export async function createCollection(
  kind: CollectionKind,
  authContext: AuthenticatedContext,
  id: string,
  nameEnc: Envelope,
  color: string | null | undefined,
): Promise<CollectionResult> {
  const vaultContext = await getVaultContext(authContext);
  if (!vaultContext) return { error: { status: 404, code: "VAULT_NOT_FOUND" } };
  const envelopeError = validateDataEnvelope(
    nameEnc,
    vaultContext.vault.id,
    `${COLLECTION_PREFIX[kind]}:${id}`,
    vaultContext.activeKeyId,
  );
  if (envelopeError !== null) return { error: { status: 400, code: envelopeError } };

  const exists = await prisma.vaultItem.findUnique({ where: { id }, select: { id: true } });
  if (exists) return { error: { status: 409, code: "ID_ALREADY_EXISTS" } };

  const nameJson = JSON.stringify(nameEnc);
  if (kind === "categories") {
    const last = await prisma.category.findFirst({
      where: { vaultId: vaultContext.vault.id },
      orderBy: { sortOrder: "desc" },
      select: { sortOrder: true },
    });
    await prisma.category.create({
      data: { id, vaultId: vaultContext.vault.id, nameEnc: nameJson, sortOrder: (last?.sortOrder ?? -1) + 1 },
    });
  } else if (kind === "folders") {
    await prisma.folder.create({ data: { id, vaultId: vaultContext.vault.id, nameEnc: nameJson } });
  } else if (kind === "projects") {
    await prisma.project.create({ data: { id, vaultId: vaultContext.vault.id, nameEnc: nameJson } });
  } else {
    await prisma.tag.create({ data: { id, vaultId: vaultContext.vault.id, nameEnc: nameJson, color: color ?? null } });
  }
  return { ok: { id } };
}

export async function updateCollection(
  kind: CollectionKind,
  authContext: AuthenticatedContext,
  id: string,
  nameEnc: Envelope,
  color: string | null | undefined,
): Promise<CollectionResult> {
  const vaultContext = await getVaultContext(authContext);
  if (!vaultContext) return { error: { status: 404, code: "VAULT_NOT_FOUND" } };

  const nameJson = JSON.stringify(nameEnc);
  if (kind === "categories") {
    const category = await prisma.category.findFirst({ where: { id, vaultId: vaultContext.vault.id } });
    if (!category) return { error: { status: 404, code: "NOT_FOUND" } };
    if (category.systemKey !== null) return { error: { status: 403, code: "SYSTEM_CATEGORY" } };
    await prisma.category.update({ where: { id }, data: { nameEnc: nameJson } });
  } else if (kind === "folders") {
    const folder = await prisma.folder.findFirst({ where: { id, vaultId: vaultContext.vault.id } });
    if (!folder) return { error: { status: 404, code: "NOT_FOUND" } };
    await prisma.folder.update({ where: { id }, data: { nameEnc: nameJson } });
  } else if (kind === "projects") {
    const project = await prisma.project.findFirst({ where: { id, vaultId: vaultContext.vault.id } });
    if (!project) return { error: { status: 404, code: "NOT_FOUND" } };
    await prisma.project.update({ where: { id }, data: { nameEnc: nameJson } });
  } else {
    const tag = await prisma.tag.findFirst({ where: { id, vaultId: vaultContext.vault.id } });
    if (!tag) return { error: { status: 404, code: "NOT_FOUND" } };
    await prisma.tag.update({ where: { id }, data: { nameEnc: nameJson, color: color ?? tag.color } });
  }
  return { ok: { id } };
}

export async function deleteCollection(
  kind: CollectionKind,
  authContext: AuthenticatedContext,
  id: string,
): Promise<CollectionResult> {
  const vaultContext = await getVaultContext(authContext);
  if (!vaultContext) return { error: { status: 404, code: "VAULT_NOT_FOUND" } };

  // Regla de no-vacío (F2-10): no se elimina si tiene registros asociados.
  if (kind === "categories") {
    const count = await prisma.vaultItem.count({ where: { categoryId: id, vaultId: vaultContext.vault.id } });
    if (count > 0) return { error: { status: 409, code: "IN_USE" } };
    const category = await prisma.category.findFirst({ where: { id, vaultId: vaultContext.vault.id } });
    if (!category) return { error: { status: 404, code: "NOT_FOUND" } };
    if (category.systemKey !== null) return { error: { status: 403, code: "SYSTEM_CATEGORY" } };
    await prisma.category.delete({ where: { id } });
  } else if (kind === "folders") {
    const count = await prisma.vaultItem.count({ where: { folderId: id, vaultId: vaultContext.vault.id } });
    if (count > 0) return { error: { status: 409, code: "IN_USE" } };
    const folder = await prisma.folder.findFirst({ where: { id, vaultId: vaultContext.vault.id } });
    if (!folder) return { error: { status: 404, code: "NOT_FOUND" } };
    await prisma.folder.delete({ where: { id } });
  } else if (kind === "projects") {
    const count = await prisma.vaultItem.count({ where: { projectId: id, vaultId: vaultContext.vault.id } });
    if (count > 0) return { error: { status: 409, code: "IN_USE" } };
    const project = await prisma.project.findFirst({ where: { id, vaultId: vaultContext.vault.id } });
    if (!project) return { error: { status: 404, code: "NOT_FOUND" } };
    await prisma.project.delete({ where: { id } });
  } else {
    const count = await prisma.vaultItemTag.count({ where: { tagId: id, item: { vaultId: vaultContext.vault.id } } });
    if (count > 0) return { error: { status: 409, code: "IN_USE" } };
    const tag = await prisma.tag.findFirst({ where: { id, vaultId: vaultContext.vault.id } });
    if (!tag) return { error: { status: 404, code: "NOT_FOUND" } };
    await prisma.tag.delete({ where: { id } });
  }
  return { ok: {} };
}

/** El AAD de colecciones reutiliza aadForItem con el prefijo correspondiente. */
export function expectedCollectionAad(kind: CollectionKind, vaultId: string, id: string): string {
  return aadForItem({ vaultId, recordId: `${COLLECTION_PREFIX[kind]}:${id}` });
}
