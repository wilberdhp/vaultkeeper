// F3-03 — Proxy HIBP Pwned Passwords con k-anonymity: solo acepta prefijos
// SHA-1 de 5 caracteres y reenvía la consulta con «Add-Padding» para dificultar
// la inferencia por longitud de respuesta. El hash completo y la contraseña
// nunca llegan aquí.
import { headers } from "next/headers";
import { getAuthenticatedContext } from "@/lib/session";
import { jsonError, jsonOk, handleRouteError } from "@/lib/security/error-handler";
import { clientKey, rateLimit } from "@/lib/security/rate-limit";
import { validatePrefix } from "@/modules/analyzer/hibp";
import { z } from "zod";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  prefix: z.string().length(5),
});

export async function POST(request: Request): Promise<Response> {
  try {
    const authContext = await getAuthenticatedContext();
    if (!authContext) return jsonError(401, "UNAUTHENTICATED");
    const headerList = await headers();
    const limit = rateLimit(clientKey("/api/v1/security/pwned", headerList.get("x-forwarded-for")), 30, 60);
    if (!limit.allowed) return jsonError(429, "RATE_LIMITED");

    const parsed = bodySchema.safeParse(await request.json());
    if (!parsed.success || !validatePrefix(parsed.data.prefix)) {
      return jsonError(400, "INVALID_PREFIX");
    }
    const prefix = parsed.data.prefix.toUpperCase();

    const response = await fetch(`https://api.pwnedpasswords.com/range/${prefix}`, {
      headers: { "Add-Padding": "true", "user-agent": "VaultKeeper" },
      signal: AbortSignal.timeout(10_000),
      cache: "no-store",
    });
    if (!response.ok) return jsonError(502, "HIBP_UNAVAILABLE");
    const ranges = await response.text();
    return jsonOk({ ranges });
  } catch (error) {
    return handleRouteError(error);
  }
}
