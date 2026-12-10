// F5-02 — Renombrado (solo CUSTOM) y eliminación de entornos. El borrado en
// cascada elimina sus variables y versiones (DATABASE.md §1.5, borrado físico).
import { prisma } from "@/lib/prisma";
import { getAuthenticatedContext } from "@/lib/session";
import { getVaultContext, validateDataEnvelope } from "@/lib/vault-server";
import { jsonError, jsonOk, handleRouteError } from "@/lib/security/error-handler";
import { updateEnvironmentSchema } from "@/lib/validations/vault";
import { appendAudit } from "@/lib/audit/service";
import { Prisma } from "@prisma/client";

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

    const environment = await prisma.projectEnvironment.findFirst({
      where: { id, project: { vaultId: vaultContext.vault.id } },
    });
    if (!environment) return jsonError(404, "NOT_FOUND");
    if (environment.envType !== "CUSTOM") return jsonError(403, "SYSTEM_ENVIRONMENT");

    const body = updateEnvironmentSchema.parse(await request.json());
    if (body.customNameEnc === undefined || body.customNameEnc === null) {
      return jsonError(400, "CUSTOM_NAME_REQUIRED");
    }
    const envelopeError = validateDataEnvelope(body.customNameEnc, vaultContext.vault.id, `env:${id}`, vaultContext.activeKeyId);
    if (envelopeError !== null) return jsonError(400, envelopeError);

    try {
      await prisma.projectEnvironment.update({
        where: { id },
        data: { customNameEnc: JSON.stringify(body.customNameEnc) },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        return jsonError(409, "ENV_ALREADY_EXISTS");
      }
      throw error;
    }

    await appendAudit({
      userId: authContext.userId,
      action: "ENV_UPDATE",
      targetType: "project_environment",
      targetId: id,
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

    const environment = await prisma.projectEnvironment.findFirst({
      where: { id, project: { vaultId: vaultContext.vault.id } },
      select: { id: true, projectId: true },
    });
    if (!environment) return jsonError(404, "NOT_FOUND");

    await prisma.projectEnvironment.delete({ where: { id } });
    await appendAudit({
      userId: authContext.userId,
      action: "ENV_DELETE",
      targetType: "project_environment",
      targetId: id,
      meta: { projectId: environment.projectId },
    });
    return jsonOk({ ok: true as const });
  } catch (error) {
    return handleRouteError(error);
  }
}
