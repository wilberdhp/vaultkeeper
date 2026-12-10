// F6-05 — Registro de backups: metadatos de cada copia descargada (versión de
// formato, nº de items, bytes y checksum SHA-256). El CONTENIDO nunca se
// sube: solo los metadatos quedan en DB para poder validar la integridad al
// restaurar (el archivo vive en el dispositivo del usuario).
import { prisma } from "@/lib/prisma";
import { getAuthenticatedContext } from "@/lib/session";
import { getVaultContext } from "@/lib/vault-server";
import { jsonError, jsonOk, handleRouteError } from "@/lib/security/error-handler";
import { backupRecordSchema } from "@/lib/validations/vault";
import { appendAudit } from "@/lib/audit/service";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  try {
    const authContext = await getAuthenticatedContext();
    if (!authContext) return jsonError(401, "UNAUTHENTICATED");
    const vaultContext = await getVaultContext(authContext);
    if (!vaultContext) return jsonError(404, "VAULT_NOT_FOUND");
    const backups = await prisma.backup.findMany({
      where: { vaultId: vaultContext.vault.id },
      orderBy: { createdAt: "desc" },
      take: 50,
    });
    return jsonOk({
      backups: backups.map((backup) => ({
        id: backup.id,
        formatVersion: backup.formatVersion,
        itemCount: backup.itemCount,
        byteSize: backup.byteSize,
        checksum: backup.checksum,
        createdAt: backup.createdAt.toISOString(),
        restoredAt: backup.restoredAt?.toISOString() ?? null,
      })),
    });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    const authContext = await getAuthenticatedContext();
    if (!authContext) return jsonError(401, "UNAUTHENTICATED");
    const vaultContext = await getVaultContext(authContext);
    if (!vaultContext) return jsonError(404, "VAULT_NOT_FOUND");
    const body = backupRecordSchema.parse(await request.json());
    const backup = await prisma.backup.create({
      data: {
        vaultId: vaultContext.vault.id,
        formatVersion: body.formatVersion,
        itemCount: body.itemCount,
        byteSize: body.byteSize,
        checksum: body.checksum,
      },
    });
    await appendAudit({
      userId: authContext.userId,
      action: "BACKUP_CREATE",
      targetType: "backup",
      targetId: backup.id,
      meta: { itemCount: body.itemCount, formatVersion: body.formatVersion },
    });
    return jsonOk({ id: backup.id }, 201);
  } catch (error) {
    return handleRouteError(error);
  }
}
