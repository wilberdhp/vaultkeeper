// F5-01 — Creación de proyectos con los campos §10.1 completos. Todos los
// textos viajan cifrados en sobres v1 con AAD «proj:<id>»; el servidor valida
// estructura y pertenencia, nunca contenido.
import { prisma } from "@/lib/prisma";
import { getAuthenticatedContext } from "@/lib/session";
import { getVaultContext, validateDataEnvelope } from "@/lib/vault-server";
import { jsonError, jsonOk, handleRouteError } from "@/lib/security/error-handler";
import { createNamedCollectionSchema, projectExtraSchema } from "@/lib/validations/vault";
import { appendAudit } from "@/lib/audit/service";
import { envelopeColumns } from "@/lib/project-server";
import type { Envelope } from "@/modules/crypto/envelope";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  try {
    const authContext = await getAuthenticatedContext();
    if (!authContext) return jsonError(401, "UNAUTHENTICATED");
    const vaultContext = await getVaultContext(authContext);
    if (!vaultContext) return jsonError(404, "VAULT_NOT_FOUND");

    const raw = (await request.json()) as Record<string, unknown>;
    const base = createNamedCollectionSchema.parse(raw);
    const extra = projectExtraSchema.parse(raw);
    const id = base.id;

    // id único global: comprobar contra las tablas de colecciones + items
    const clash =
      (await prisma.project.findUnique({ where: { id }, select: { id: true } })) ??
      (await prisma.category.findUnique({ where: { id }, select: { id: true } })) ??
      (await prisma.folder.findUnique({ where: { id }, select: { id: true } })) ??
      (await prisma.tag.findUnique({ where: { id }, select: { id: true } }));
    if (clash) return jsonError(409, "ID_ALREADY_EXISTS");

    const envelopeError =
      validateDataEnvelope(base.nameEnc, vaultContext.vault.id, `proj:${id}`, vaultContext.activeKeyId) ??
      ([extra.descriptionEnc, extra.repoUrlEnc, extra.techStackEnc, extra.pathEnc, extra.notesEnc]
        .filter((enc) => enc !== undefined && enc !== null)
        .map((enc) => validateDataEnvelope(enc as Envelope, vaultContext.vault.id, `proj:${id}`, vaultContext.activeKeyId))
        .find((error) => error !== null) ?? null);
    if (envelopeError !== null) return jsonError(400, envelopeError);

    await prisma.project.create({
      data: {
        id,
        vaultId: vaultContext.vault.id,
        nameEnc: JSON.stringify(base.nameEnc),
        ...envelopeColumns(extra),
      },
    });

    await appendAudit({
      userId: authContext.userId,
      action: "PROJECT_CREATE",
      targetType: "project",
      targetId: id,
    });
    return jsonOk({ id }, 201);
  } catch (error) {
    return handleRouteError(error);
  }
}
