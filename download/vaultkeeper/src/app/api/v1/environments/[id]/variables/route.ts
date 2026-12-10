// F5-03 — Creación de variables cifradas por entorno. Nombre y valor SIEMPRE
// cifrados (sobres v1 con AAD «var:<id>»), incluso los públicos (DATABASE.md §1.1).
import { prisma } from "@/lib/prisma";
import { getAuthenticatedContext } from "@/lib/session";
import { getVaultContext, validateDataEnvelope } from "@/lib/vault-server";
import { jsonError, jsonOk, handleRouteError } from "@/lib/security/error-handler";
import { createEnvVarSchema } from "@/lib/validations/vault";
import { appendAudit } from "@/lib/audit/service";
import type { Envelope } from "@/modules/crypto/envelope";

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
    const { id: environmentId } = await params;

    const environment = await prisma.projectEnvironment.findFirst({
      where: { id: environmentId, project: { vaultId: vaultContext.vault.id } },
      select: { id: true },
    });
    if (!environment) return jsonError(404, "ENV_NOT_FOUND");

    const body = createEnvVarSchema.parse(await request.json());
    const envelopes: (Envelope | null | undefined)[] = [body.nameEnc, body.valueEnc, body.descriptionEnc];
    const envelopeError =
      envelopes
        .filter((enc) => enc !== undefined && enc !== null)
        .map((enc) => validateDataEnvelope(enc as Envelope, vaultContext.vault.id, `var:${body.id}`, vaultContext.activeKeyId))
        .find((error) => error !== null) ?? null;
    if (envelopeError !== null) return jsonError(400, envelopeError);

    await prisma.envVariable.create({
      data: {
        id: body.id,
        environmentId,
        nameEnc: JSON.stringify(body.nameEnc),
        valueEnc: JSON.stringify(body.valueEnc),
        descriptionEnc: body.descriptionEnc !== undefined && body.descriptionEnc !== null ? JSON.stringify(body.descriptionEnc) : null,
        varType: body.varType,
        classification: body.classification,
        required: body.required,
        keyId: vaultContext.activeKeyId,
      },
    });

    await appendAudit({
      userId: authContext.userId,
      action: "ENVVAR_CREATE",
      targetType: "env_variable",
      targetId: body.id,
      meta: { environmentId, classification: body.classification },
    });
    return jsonOk({ id: body.id }, 201);
  } catch (error) {
    return handleRouteError(error);
  }
}
