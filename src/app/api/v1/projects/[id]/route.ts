// F5-01 — Actualización §10.1 y eliminación de proyectos. La actualización
// acepta cualquier subconjunto de sobres (nombre incluido); la eliminación
// mantiene la regla de no-vacío del servidor (SEC-13/A2).
import { prisma } from "@/lib/prisma";
import { getAuthenticatedContext } from "@/lib/session";
import { getVaultContext, validateDataEnvelope } from "@/lib/vault-server";
import { jsonError, jsonOk, handleRouteError } from "@/lib/security/error-handler";
import { updateProjectSchema } from "@/lib/validations/vault";
import { deleteCollection } from "@/lib/collections-server";
import { appendAudit } from "@/lib/audit/service";
import { envelopeColumns } from "@/lib/project-server";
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

    const project = await prisma.project.findFirst({ where: { id, vaultId: vaultContext.vault.id } });
    if (!project) return jsonError(404, "NOT_FOUND");

    const body = updateProjectSchema.parse(await request.json());
    const data: Record<string, string | null> = {};
    const provided: (Envelope | null | undefined)[] = [body.nameEnc, body.descriptionEnc, body.repoUrlEnc, body.techStackEnc, body.pathEnc, body.notesEnc];
    const envelopeError =
      provided
        .filter((enc) => enc !== undefined && enc !== null)
        .map((enc) => validateDataEnvelope(enc as Envelope, vaultContext.vault.id, `proj:${id}`, vaultContext.activeKeyId))
        .find((error) => error !== null) ?? null;
    if (envelopeError !== null) return jsonError(400, envelopeError);

    if (body.nameEnc !== undefined) {
      if (body.nameEnc === null) return jsonError(400, "NAME_REQUIRED");
      data.nameEnc = JSON.stringify(body.nameEnc);
    }
    Object.assign(data, envelopeColumns(body));

    await prisma.project.update({ where: { id }, data });
    await appendAudit({
      userId: authContext.userId,
      action: "PROJECT_UPDATE",
      targetType: "project",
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
    const { id } = await params;
    const result = await deleteCollection("projects", authContext, id);
    if (result.error) return jsonError(result.error.status, result.error.code);
    await appendAudit({
      userId: authContext.userId,
      action: "PROJECT_DELETE",
      targetType: "project",
      targetId: id,
    });
    return jsonOk({ ok: true as const });
  } catch (error) {
    return handleRouteError(error);
  }
}
