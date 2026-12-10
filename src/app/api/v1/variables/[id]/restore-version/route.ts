// F5-07 — Restauración de una versión de variable: genera una versión nueva
// con el estado ACTUAL (changeReason RESTORE) y sobrescribe los campos con el
// snapshot elegido. Los sobres se reutilizan verbatim: comparten el AAD de la
// variable, por lo que siguen siendo válidos sin descifrar en servidor.
import { prisma } from "@/lib/prisma";
import { getAuthenticatedContext } from "@/lib/session";
import { getVaultContext } from "@/lib/vault-server";
import { jsonError, jsonOk, handleRouteError } from "@/lib/security/error-handler";
import { restoreEnvVarVersionSchema } from "@/lib/validations/vault";
import { appendAudit } from "@/lib/audit/service";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: Promise<{ id: string }>;
}

interface VarSnapshot {
  nameEnc: string;
  valueEnc: string;
  descriptionEnc: string | null;
  varType: string;
  classification: string;
  required: boolean;
}

export async function POST(request: Request, { params }: RouteParams): Promise<Response> {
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

    const body = restoreEnvVarVersionSchema.parse(await request.json());
    const version = await prisma.secretVersion.findFirst({
      where: { id: body.versionId, envVarId: id, parentType: "ENV_VARIABLE" },
    });
    if (!version) return jsonError(404, "VERSION_NOT_FOUND");

    let snapshot: VarSnapshot;
    try {
      const parsed: unknown = JSON.parse(version.payloadEnc);
      snapshot = (
        parsed as {
          nameEnc: string;
          valueEnc: string;
          descriptionEnc: string | null;
          varType: string;
          classification: string;
          required: boolean;
        }
      );
      if (typeof snapshot.nameEnc !== "string" || typeof snapshot.valueEnc !== "string") {
        return jsonError(422, "VERSION_CORRUPT");
      }
    } catch {
      return jsonError(422, "VERSION_CORRUPT");
    }

    const nextVersionNo =
      (await prisma.secretVersion.findFirst({
        where: { envVarId: id },
        orderBy: { versionNo: "desc" },
        select: { versionNo: true },
      }))?.versionNo ?? 0;

    await prisma.$transaction(async (tx) => {
      // Versión nueva con el estado actual (criterio F5-07).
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
          changeReason: "RESTORE",
          keyId: existing.keyId,
        },
      });
      await tx.envVariable.update({
        where: { id },
        data: {
          nameEnc: snapshot.nameEnc,
          valueEnc: snapshot.valueEnc,
          descriptionEnc: snapshot.descriptionEnc,
          varType: isVarType(snapshot.varType) ? snapshot.varType : "STRING",
          classification: isClassification(snapshot.classification) ? snapshot.classification : "SECRET",
          required: snapshot.required,
          rotatedAt: new Date(),
        },
      });
    });

    await appendAudit({
      userId: authContext.userId,
      action: "ENVVAR_RESTORE",
      targetType: "env_variable",
      targetId: id,
      meta: { restoredVersionNo: version.versionNo },
    });
    return jsonOk({ ok: true as const });
  } catch (error) {
    return handleRouteError(error);
  }
}

function isVarType(value: string): value is "STRING" | "NUMBER" | "BOOLEAN" | "JSON" | "MULTI_LINE" | "URL" {
  return ["STRING", "NUMBER", "BOOLEAN", "JSON", "MULTI_LINE", "URL"].includes(value);
}

function isClassification(value: string): value is "SECRET" | "PUBLIC_CONFIG" | "INTERNAL_CONFIG" | "OPTIONAL" {
  return ["SECRET", "PUBLIC_CONFIG", "INTERNAL_CONFIG", "OPTIONAL"].includes(value);
}
