// F6-01 — Login propio con segundo factor TOTP y bloqueo por intentos.
// Flujo: (1) verifica email+password (Argon2id del módulo kdf), (2) si hay
// MFA activo exige código TOTP (RFC 6238, secreto cifrado con clave de
// servidor), (3) crea la sesión vía better-auth (cookies y hooks estándar:
// LOGIN_SUCCESS + registro de dispositivo). Los fallos auditan LOGIN_FAILURE
// y 5 fallos/5 min por usuario disparan LOCKOUT (SEC-06).
import { prisma } from "@/lib/prisma";
import { jsonError, jsonOk, handleRouteError } from "@/lib/security/error-handler";
import { verifyAccountPassword } from "@/modules/crypto/kdf";
import { serverDecrypt } from "@/lib/server-key";
import { verifyTotp } from "@/modules/crypto/totp";
import { appendAudit } from "@/lib/audit/service";
import { loginRequestSchema } from "@/lib/validations/vault";
import { auth } from "@/lib/auth";

export const dynamic = "force-dynamic";

const LOCKOUT_WINDOW_MS = 5 * 60 * 1000;
const LOCKOUT_MAX_FAILURES = 5;

export async function POST(request: Request): Promise<Response> {
  try {
    const parsed = loginRequestSchema.safeParse(await request.json());
    if (!parsed.success) return jsonError(400, "INVALID_BODY");
    const { email, password, totpCode } = parsed.data;

    const user = await prisma.user.findUnique({
      where: { email: email.toLowerCase() },
      select: { id: true, totpSecretEnc: true },
    });
    const account = user === null ? null : await prisma.account.findFirst({ where: { userId: user.id, providerId: "credential" } });
    const passwordOk = user !== null && account !== null && account.password !== null && (await verifyAccountPassword(password, account.password));
    if (!passwordOk || user === null) {
      await recordFailure(user?.id ?? null);
      return jsonError(401, "INVALID_CREDENTIALS");
    }

    // MFA TOTP (F6-01): obligatorio si está activo.
    if (user.totpSecretEnc !== null) {
      if (totpCode === undefined || totpCode.trim() === "") {
        return jsonOk({ totpRequired: true });
      }
      let valid = false;
      try {
        valid = await verifyTotp(serverDecrypt(user.totpSecretEnc), totpCode, Date.now());
      } catch {
        valid = false; // secreto ilegible = segundo factor fallido
      }
      if (!valid) {
        await recordFailure(user.id);
        return jsonError(401, "INVALID_TOTP");
      }
    }

    // Sesión estándar de better-auth: mismas cookies, hooks y rate limit.
    const result = await auth.api.signInEmail({
      body: { email, password },
      headers: request.headers,
      returnHeaders: true,
    });

    const response = new Response(JSON.stringify({ totpRequired: false, ok: true }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
    result.headers.forEach((value, key) => {
      if (key.toLowerCase() === "set-cookie") response.headers.append("set-cookie", value);
    });
    return response;
  } catch (error) {
    return handleRouteError(error);
  }
}

async function recordFailure(userId: string | null): Promise<void> {
  if (userId === null) return; // email desconocido: nada de userIds falsos en auditoría
  const windowStart = new Date(Date.now() - LOCKOUT_WINDOW_MS);
  const recent = await prisma.securityAudit.count({
    where: { userId, action: "LOGIN_FAILURE", createdAt: { gte: windowStart } },
  });
  if (recent + 1 >= LOCKOUT_MAX_FAILURES) {
    await appendAudit({ userId, action: "LOCKOUT", result: "FAILURE", meta: { windowMinutes: 5, max: LOCKOUT_MAX_FAILURES } });
  }
  await appendAudit({ userId, action: "LOGIN_FAILURE", result: "FAILURE", targetType: "user", targetId: userId });
}
