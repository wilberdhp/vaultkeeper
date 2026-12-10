// F1-08 — Rotación de la envoltura bajo contraseña maestra (§8):
// re-envuelve la MISMA VDK; el servidor reemplaza la clave ACTIVE y retira la
// anterior (RETIRED 24 h, purga programada). El servidor no puede validar el
// contenido: solo estructura y AAD (Zero-Knowledge).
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
      include: { keys: { where: { keyType: "PASSWORD", status: "ACTIVE" } } },
    });
    if (!vault || vault.keys.length === 0) return jsonError(404, "VAULT_NOT_FOUND");

    const { wrapped } = rotatePasswordSchema.parse(await request.json());
    const kdfParams = assertWrappedKeyEnvelope(wrapped);

    const activeKey = vault.keys[0]!;
    if (wrapped.keyId !== null && wrapped.keyId !== activeKey.keyId) {
      // La VDK no cambia en una rotación de contraseña: el keyId debe coincidir.
      return jsonError(400, "KEY_ID_MISMATCH");
    }
    const expectedAad = aadForWrappedKey({ vaultId: vault.id, recordId: activeKey.keyId }, "PASSWORD");
    if (wrapped.aad !== expectedAad) return jsonError(400, "AAD_MISMATCH");

    const now = new Date();
    await prisma.$transaction(async (tx) => {
      await tx.vaultKey.update({
        where: { id: activeKey.id },
        data: { status: "RETIRED", retiredAt: now },
      });
      await tx.vaultKey.create({
        data: {
          vaultId: vault.id,
          keyId: activeKey.keyId,
          keyType: "PASSWORD",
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
        action: "MASTER_PASSWORD_CHANGE",
        targetType: "vault_key",
        targetId: activeKey.keyId,
        meta: { cryptoVersion: wrapped.v },
      }),
    );
    return jsonOk({ ok: true });
  } catch (error) {
    return handleRouteError(error);
  }
}
