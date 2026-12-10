// F1-08 — Regeneración de la clave de recuperación (§9): nueva envoltura
// RECOVERY de la misma VDK; la anterior queda RETIRED e inservible.
import { headers } from "next/headers";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedContext } from "@/lib/session";
import { jsonError, jsonOk, handleRouteError } from "@/lib/security/error-handler";
import { rotatePasswordSchema } from "@/lib/validations/vault";
import { appendAudit } from "@/lib/audit/service";
import { buildAuditRequestContext } from "@/lib/security/request-context";
import { aadForWrappedKey } from "@/modules/crypto/aad";
import { assertWrappedKeyEnvelope } from "@/modules/crypto/envelope";
import { kdfParamsToJson } from "@/modules/crypto/kdf";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  try {
    const authContext = await getAuthenticatedContext();
    if (!authContext) return jsonError(401, "UNAUTHENTICATED");

    const vault = await prisma.vault.findUnique({
      where: { userId: authContext.userId },
      include: { keys: { where: { keyType: "RECOVERY", status: "ACTIVE" } } },
    });
    if (!vault) return jsonError(404, "VAULT_NOT_FOUND");

    const { wrapped } = rotatePasswordSchema.parse(await request.json());
    const kdfParams = assertWrappedKeyEnvelope(wrapped);

    const activeKey = vault.keys[0] ?? null;
    if (activeKey) {
      const expectedAad = aadForWrappedKey({ vaultId: vault.id, recordId: activeKey.keyId }, "RECOVERY");
      if (wrapped.aad !== expectedAad) return jsonError(400, "AAD_MISMATCH");
      if (wrapped.keyId !== null && wrapped.keyId !== activeKey.keyId) {
        return jsonError(400, "KEY_ID_MISMATCH");
      }
    }

    const now = new Date();
    await prisma.$transaction(async (tx) => {
      if (activeKey) {
        await tx.vaultKey.update({
          where: { id: activeKey.id },
          data: { status: "RETIRED", retiredAt: now },
        });
      }
      await tx.vaultKey.create({
        data: {
          vaultId: vault.id,
          keyId: activeKey?.keyId ?? wrapped.aad.split(":")[8] ?? "unknown",
          keyType: "RECOVERY",
          status: "ACTIVE",
          wrapped: JSON.stringify(wrapped),
          kdfParams: kdfParamsToJson(kdfParams),
          cryptoVersion: wrapped.v.toString(),
        },
      });
    });

    const headerList = await headers();
    await appendAudit(
      buildAuditRequestContext(headerList, {
        userId: authContext.userId,
        action: "RECOVERY_REGENERATED",
        targetType: "vault_key",
        targetId: activeKey?.keyId ?? null,
        meta: { cryptoVersion: wrapped.v },
      }),
    );
    return jsonOk({ ok: true });
  } catch (error) {
    return handleRouteError(error);
  }
}
