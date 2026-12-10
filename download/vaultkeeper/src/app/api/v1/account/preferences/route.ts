// F6-07 — Preferencias de usuario (tema, idioma, notificaciones). Datos de
// UI, nunca secretos; se persisten en user.preferences y el cliente las
// aplica al cargar la sesión.
import { prisma } from "@/lib/prisma";
import { getAuthenticatedContext } from "@/lib/session";
import { jsonError, jsonOk, handleRouteError } from "@/lib/security/error-handler";
import { preferencesSchema } from "@/lib/validations/vault";
import { appendAudit } from "@/lib/audit/service";

export const dynamic = "force-dynamic";

export interface UserPreferences {
  theme: "system" | "light" | "dark";
  locale: "es" | "en";
  notifications: boolean;
}

const DEFAULTS: UserPreferences = { theme: "system", locale: "es", notifications: true };

export async function GET(): Promise<Response> {
  try {
    const authContext = await getAuthenticatedContext();
    if (!authContext) return jsonError(401, "UNAUTHENTICATED");
    const user = await prisma.user.findUnique({
      where: { id: authContext.userId },
      select: { preferences: true },
    });
    if (!user) return jsonError(404, "NOT_FOUND");
    const stored = (user.preferences ?? {}) as Partial<UserPreferences>;
    return jsonOk({ preferences: { ...DEFAULTS, ...stored } });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function PATCH(request: Request): Promise<Response> {
  try {
    const authContext = await getAuthenticatedContext();
    if (!authContext) return jsonError(401, "UNAUTHENTICATED");
    const user = await prisma.user.findUnique({
      where: { id: authContext.userId },
      select: { preferences: true },
    });
    if (!user) return jsonError(404, "NOT_FOUND");

    const body = preferencesSchema.parse(await request.json());
    const current = { ...DEFAULTS, ...((user.preferences ?? {}) as Partial<UserPreferences>) };
    const next: UserPreferences = { ...current, ...body };
    await prisma.user.update({
      where: { id: authContext.userId },
      // Json plano (InputJsonValue exige índice de firma; se serializa).
      data: { preferences: JSON.parse(JSON.stringify(next)) },
    });
    await appendAudit({
      userId: authContext.userId,
      action: "SETTINGS_CHANGE",
      targetType: "preferences",
      targetId: authContext.userId,
      meta: { fields: Object.keys(body).join(",") },
    });
    return jsonOk({ preferences: next });
  } catch (error) {
    return handleRouteError(error);
  }
}
