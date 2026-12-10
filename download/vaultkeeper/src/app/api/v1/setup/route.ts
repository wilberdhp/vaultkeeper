// F1-06 — Primer arranque (§6 de CRYPTOGRAPHY.md).
// Reglas de seguridad:
//  1. Solo funciona con la base de datos SIN propietario (superficie mínima,
//     SECURITY.md §4); después se autodesactiva (403).
//  2. La VDK llega ya envuelta dos veces (maestra y recuperación): el servidor
//     nunca recibe la maestra, la recuperación ni la VDK en claro.
//  3. Se valida que los AAD apunten a la bóveda nueva y a los keyId enviados.
import { headers } from "next/headers";
import { prisma } from "@/lib/prisma";
import { auth } from "@/lib/auth";
import { setupRequestSchema } from "@/lib/validations/vault";
import { jsonError, jsonOk, handleRouteError } from "@/lib/security/error-handler";
import { clientKey, rateLimit } from "@/lib/security/rate-limit";
import { buildAuditRequestContext } from "@/lib/security/request-context";
import { appendAudit } from "@/lib/audit/service";
import { aadForWrappedKey } from "@/modules/crypto/aad";
import { assertWrappedKeyEnvelope } from "@/modules/crypto/envelope";
import { kdfParamsToJson } from "@/modules/crypto/kdf";

export const dynamic = "force-dynamic";

const SYSTEM_CATEGORIES = [
  "WEB_ACCOUNT",
  "SOCIAL",
  "BANKING",
  "FINANCE",
  "SHOPPING",
  "ENTERTAINMENT",
  "WORK",
  "DEVELOPMENT",
  "EDUCATION",
  "OTHER",
] as const;

export async function POST(request: Request): Promise<Response> {
  try {
    const headerList = await headers();
    const limit = rateLimit(clientKey("/api/v1/setup", headerList.get("x-forwarded-for")), 3, 300);
    if (!limit.allowed) {
      return jsonError(429, "RATE_LIMITED", `espera ${limit.retryAfterSeconds}s`);
    }

    const userCount = await prisma.user.count();
    if (userCount > 0) {
      return jsonError(403, "ALREADY_INITIALIZED");
    }

    const body = setupRequestSchema.parse(await request.json());
    const { vaultId, email, accountPassword, displayName, passwordKey, recoveryKey } = body;

    // Los sobres deben declarar KDF (envolturas) y sus AAD deben cuadrar.
    // (llegan como objetos validados por Zod; parseEnvelope solo aplica a los
    // strings almacenados en la base de datos)
    const passwordKdf = assertWrappedKeyEnvelope(passwordKey.wrapped);
    const recoveryKdf = assertWrappedKeyEnvelope(recoveryKey.wrapped);
    if (passwordKey.keyId !== recoveryKey.keyId) {
      return jsonError(400, "KEY_ID_MISMATCH");
    }
    const expectedPasswordAad = aadForWrappedKey({ vaultId, recordId: passwordKey.keyId }, "PASSWORD");
    const expectedRecoveryAad = aadForWrappedKey({ vaultId, recordId: recoveryKey.keyId }, "RECOVERY");
    if (passwordKey.wrapped.aad !== expectedPasswordAad || recoveryKey.wrapped.aad !== expectedRecoveryAad) {
      return jsonError(400, "AAD_MISMATCH");
    }

    // Creación del propietario (better-auth hashea la contraseña de cuenta con
    // Argon2id — F1-04). Puede crear una sesión local sin cookie cliente:
    // el propietario inicia sesión de nuevo en /login → /unlock.
    await auth.api.signUpEmail({
      body: { email, password: accountPassword, name: displayName },
    });

    const user = await prisma.user.findUniqueOrThrow({ where: { email }, select: { id: true } });

    await prisma.$transaction(async (tx) => {
      await tx.vault.create({
        data: {
          id: vaultId,
          userId: user.id,
          cryptoVersion: passwordKey.wrapped.v.toString(),
        },
      });
      await tx.vaultKey.createMany({
        data: [
          {
            vaultId,
            keyId: passwordKey.keyId,
            keyType: "PASSWORD",
            status: "ACTIVE",
            wrapped: JSON.stringify(passwordKey.wrapped),
            kdfParams: kdfParamsToJson(passwordKdf),
            cryptoVersion: passwordKey.wrapped.v.toString(),
          },
          {
            vaultId,
            keyId: recoveryKey.keyId,
            keyType: "RECOVERY",
            status: "ACTIVE",
            wrapped: JSON.stringify(recoveryKey.wrapped),
            kdfParams: kdfParamsToJson(recoveryKdf),
            cryptoVersion: recoveryKey.wrapped.v.toString(),
          },
        ],
      });
      await tx.category.createMany({
        data: SYSTEM_CATEGORIES.map((systemKey, index) => ({
          vaultId,
          systemKey,
          sortOrder: index,
        })),
      });
    });

    await appendAudit(
      buildAuditRequestContext(headerList, {
        userId: user.id,
        action: "SETUP_COMPLETED",
        targetType: "vault",
        targetId: vaultId,
        result: "SUCCESS",
        meta: { cryptoVersion: passwordKey.wrapped.v },
      }),
    );

    return jsonOk({ vaultId }, 201);
  } catch (error) {
    return handleRouteError(error);
  }
}
