// F5-02 — Creación de entornos por proyecto (5 tipos + CUSTOM). Sin
// compartición automática: cada entorno es independiente. La unicidad la
// aplica la constraint [projectId, envType, customNameEnc].
import { prisma } from "@/lib/prisma";
import { getAuthenticatedContext } from "@/lib/session";
import { getVaultContext, validateDataEnvelope } from "@/lib/vault-server";
import { jsonError, jsonOk, handleRouteError } from "@/lib/security/error-handler";
import { createEnvironmentSchema } from "@/lib/validations/vault";
import { appendAudit } from "@/lib/audit/service";
import { Prisma } from "@prisma/client";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function POST(request: Request, { params }: RouteParams): Promise<Response> {
  try {
    const authContext = await getAuthenticatedContext();
    if (!authContext) return jsonError(401, "UNAUTHENTICATED");
    const vaultContext = await getVaultContext(authContext);
    if (!vaultContext) return jsonError(404, "VAULT_NOT_FOUND");
    const { id: projectId } = await params;

    const project = await prisma.project.findFirst({
      where: { id: projectId, vaultId: vaultContext.vault.id },
      select: { id: true },
    });
    if (!project) return jsonError(404, "PROJECT_NOT_FOUND");

    const body = createEnvironmentSchema.parse(await request.json());
    if (body.envType === "CUSTOM") {
      if (body.customNameEnc === undefined || body.customNameEnc === null) {
        return jsonError(400, "CUSTOM_NAME_REQUIRED");
      }
      const envelopeError = validateDataEnvelope(body.customNameEnc, vaultContext.vault.id, `env:${body.id}`, vaultContext.activeKeyId);
      if (envelopeError !== null) return jsonError(400, envelopeError);
    } else if (body.customNameEnc !== undefined && body.customNameEnc !== null) {
      return jsonError(400, "CUSTOM_NAME_ONLY_FOR_CUSTOM");
    }

    try {
      await prisma.projectEnvironment.create({
        data: {
          id: body.id,
          projectId,
          envType: body.envType,
          customNameEnc: body.customNameEnc !== undefined && body.customNameEnc !== null ? JSON.stringify(body.customNameEnc) : null,
        },
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
        return jsonError(409, "ENV_ALREADY_EXISTS");
      }
      throw error;
    }

    await appendAudit({
      userId: authContext.userId,
      action: "ENV_CREATE",
      targetType: "project_environment",
      targetId: body.id,
      meta: { projectId, envType: body.envType },
    });
    return jsonOk({ id: body.id }, 201);
  } catch (error) {
    return handleRouteError(error);
  }
}
