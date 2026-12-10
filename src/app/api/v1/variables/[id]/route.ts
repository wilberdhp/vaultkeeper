// F5-03/F5-07 — Actualización y borrado de variables. Toda edición de
// contenido (nombre/valor/descripción) genera un SecretVersion del estado
// ANTERIOR (DATABASE.md §1.4); cambiar el valor actualiza rotatedAt. La
// auditoría registra el hecho, jamás los valores.
import { prisma } from "@/lib/prisma";
import { getAuthenticatedContext } from "@/lib/session";
import { getVaultContext, validateDataEnvelope } from "@/lib/vault-server";
import { jsonError, jsonOk, handleRouteError } from "@/lib/security/error-handler";
import { updateEnvVarSchema } from "@/lib/validations/vault";
import { appendAudit } from "@/lib/audit/service";
import type { Envelope } from "@/modules/crypto/envelope";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, { params }: RouteParams): Promise<Response> {
  try {
    const authContext = await getAuthenticatedContext();
    if (!authContext) return jsonError(401, "UNAUTHENTICATED");
    const vaultContext = await getVaultContext(authContext);
    if (!vaultContext) return jsonError(404, "VAULT_NOT_FOUND");
    const { id } = await params;

    const existing = await prisma.envVariable.findFirst({
      where: { id, environment: { project: { vaultId: vaultContext.vault.id } } },
    });
    if (!existing) return jsonError(404, "NOT_FOUND");

    const body = updateEnvVarSchema.parse(await request.json());
    const provided: (Envelope | null | undefined)[] = [body.nameEnc, body.valueEnc, body.descriptionEnc];
    const envelopeError =
      provided
        .filter((enc) => enc !== undefined && enc !== null)
        .map((enc) => validateDataEnvelope(enc as Envelope, vaultContext.vault.id, `var:${id}`, vaultContext.activeKeyId))
        .find((error) => error !== null) ?? null;
    if (envelopeError !== null) return jsonError(400, envelopeError);

    const contentChanged = body.nameEnc !== undefined || body.valueEnc !== undefined || body.descriptionEnc !== undefined;
    const data: Record<string, unknown> = {};
    if (body.nameEnc !== undefined) data.nameEnc = JSON.stringify(body.nameEnc);
    if (body.valueEnc !== undefined) data.valueEnc = JSON.stringify(body.valueEnc);
    if (body.descriptionEnc !== undefined) {
      data.descriptionEnc = body.descriptionEnc === null ? null : JSON.stringify(body.descriptionEnc);
    }
    if (body.varType !== undefined) data.varType = body.varType;
    if (body.classification !== undefined) data.classification = body.classification;
    if (body.required !== undefined) data.required = body.required;
    if (body.status !== undefined) data.status = body.status;
    if (body.valueEnc !== undefined) data.rotatedAt = new Date();

    await prisma.$transaction(async (tx) => {
      if (contentChanged) {
        // Snapshot del estado ANTERIOR: sobres íntegros copiados tal cual
        // (mismo AAD de la variable) + metadatos planos no sensibles.
        const nextVersionNo =
          (await tx.secretVersion.findFirst({
            where: { envVarId: id },
            orderBy: { versionNo: "desc" },
            select: { versionNo: true },
          }))?.versionNo ?? 0;
        await tx.secretVersion.create({
          data: {
            vaultId: vaultContext.vault.id,
            parentType: "ENV_VARIABLE",
            envVarId: id,
            versionNo: nextVersionNo + 1,
            payloadEnc: JSON.stringify({
              nameEnc: existing.nameEnc,
              valueEnc: existing.valueEnc,
              descriptionEnc: existing.descriptionEnc,
              varType: existing.varType,
              classification: existing.classification,
              required: existing.required,
            }),
            changeReason: "EDIT",
            keyId: existing.keyId,
          },
        });
      }
      await tx.envVariable.update({ where: { id }, data });
    });

    await appendAudit({
      userId: authContext.userId,
      action: "ENVVAR_UPDATE",
      targetType: "env_variable",
      targetId: id,
      meta: { valueChanged: body.valueEnc !== undefined },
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

    const existing = await prisma.envVariable.findFirst({
      where: { id, environment: { project: { vaultId: vaultContext.vault.id } } },
      select: { id: true, environmentId: true },
    });
    if (!existing) return jsonError(404, "NOT_FOUND");

    // El borrado físico elimina en cascada sus versiones (DATABASE.md §1.5).
    await prisma.envVariable.delete({ where: { id } });
    await appendAudit({
      userId: authContext.userId,
      action: "ENVVAR_DELETE",
      targetType: "env_variable",
      targetId: id,
      meta: { environmentId: existing.environmentId },
    });
    return jsonOk({ ok: true as const });
  } catch (error) {
    return handleRouteError(error);
  }
}
