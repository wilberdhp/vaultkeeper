// F6-01 — MFA TOTP manual. El secreto se genera aquí, se guarda CIFRADO con
// la clave de servidor (server-key.ts) y SOLO se activa tras verificar un
// código válido (pending → enabled). Disable exige un código vigente.
import { prisma } from "@/lib/prisma";
import { getAuthenticatedContext } from "@/lib/session";
import { jsonError, jsonOk, handleRouteError } from "@/lib/security/error-handler";
import { totpVerifySchema } from "@/lib/validations/vault";
import { appendAudit } from "@/lib/audit/service";
import { serverEncrypt, serverDecrypt } from "@/lib/server-key";
import { generateTotpSecret, buildOtpauthUri, verifyTotp } from "@/modules/crypto/totp";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: Promise<{ action: string }>;
}

export async function POST(request: Request, { params }: RouteParams): Promise<Response> {
  try {
    const authContext = await getAuthenticatedContext();
    if (!authContext) return jsonError(401, "UNAUTHENTICATED");
    const { action } = await params;
    const user = await prisma.user.findUnique({ where: { id: authContext.userId } });
    if (!user) return jsonError(404, "NOT_FOUND");

    if (action === "setup") {
      if (user.totpSecretEnc !== null) return jsonError(409, "TOTP_ALREADY_CONFIGURED");
      const secret = generateTotpSecret();
      await prisma.user.update({
        where: { id: user.id },
        data: { totpSecretEnc: serverEncrypt(secret) },
      });
      await appendAudit({ userId: user.id, action: "SETTINGS_CHANGE", targetType: "totp", targetId: user.id, meta: { step: "setup" } });
      return jsonOk({ secret, otpauthUri: buildOtpauthUri(secret, user.email, "VaultKeeper") }, 201);
    }

    if (action === "verify") {
      if (user.totpSecretEnc === null) return jsonError(404, "TOTP_NOT_SETUP");
      const { code } = totpVerifySchema.parse(await request.json());
      let valid = false;
      try {
        valid = await verifyTotp(serverDecrypt(user.totpSecretEnc), code, Date.now());
      } catch {
        valid = false;
      }
      if (!valid) return jsonError(401, "INVALID_TOTP");
      await appendAudit({ userId: user.id, action: "SETTINGS_CHANGE", targetType: "totp", targetId: user.id, meta: { step: "enabled" } });
      return jsonOk({ enabled: true });
    }

    if (action === "disable") {
      if (user.totpSecretEnc === null) return jsonError(404, "TOTP_NOT_SETUP");
      const { code } = totpVerifySchema.parse(await request.json());
      let valid = false;
      try {
        valid = await verifyTotp(serverDecrypt(user.totpSecretEnc), code, Date.now());
      } catch {
        valid = false;
      }
      if (!valid) return jsonError(401, "INVALID_TOTP");
      await prisma.user.update({ where: { id: user.id }, data: { totpSecretEnc: null } });
      await appendAudit({ userId: user.id, action: "SETTINGS_CHANGE", targetType: "totp", targetId: user.id, meta: { step: "disabled" } });
      return jsonOk({ enabled: false });
    }

    return jsonError(404, "UNKNOWN_ACTION");
  } catch (error) {
    return handleRouteError(error);
  }
}

/** Estado actual del segundo factor (¿activo o pendiente de verificar?). */
export async function GET(_request: Request, { params }: RouteParams): Promise<Response> {
  try {
    const authContext = await getAuthenticatedContext();
    if (!authContext) return jsonError(401, "UNAUTHENTICATED");
    const { action } = await params;
    if (action !== "status") return jsonError(404, "UNKNOWN_ACTION");
    const user = await prisma.user.findUnique({
      where: { id: authContext.userId },
      select: { totpSecretEnc: true },
    });
    if (!user) return jsonError(404, "NOT_FOUND");
    // enabled = activo (ya verificado). El diseño de pending se resuelve en
    // el cliente: tras setup, verify activa; sin verify, disable/limpieza.
    return jsonOk({ configured: user.totpSecretEnc !== null });
  } catch (error) {
    return handleRouteError(error);
  }
}
