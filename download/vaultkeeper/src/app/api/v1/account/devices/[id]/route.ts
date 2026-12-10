// F6-02 — Confianza y olvido de un dispositivo concreto.
import { prisma } from "@/lib/prisma";
import { getAuthenticatedContext } from "@/lib/session";
import { jsonError, jsonOk, handleRouteError } from "@/lib/security/error-handler";
import { deviceUpdateSchema } from "@/lib/validations/vault";
import { appendAudit } from "@/lib/audit/service";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, { params }: RouteParams): Promise<Response> {
  try {
    const authContext = await getAuthenticatedContext();
    if (!authContext) return jsonError(401, "UNAUTHENTICATED");
    const { id } = await params;
    const device = await prisma.device.findFirst({ where: { id, userId: authContext.userId } });
    if (!device) return jsonError(404, "NOT_FOUND");
    const { trusted } = deviceUpdateSchema.parse(await request.json());
    await prisma.device.update({ where: { id }, data: { trusted } });
    await appendAudit({
      userId: authContext.userId,
      action: "SETTINGS_CHANGE",
      targetType: "device",
      targetId: id,
      meta: { trusted },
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
    const device = await prisma.device.findFirst({ where: { id, userId: authContext.userId } });
    if (!device) return jsonError(404, "NOT_FOUND");
    await prisma.device.delete({ where: { id } });
    await appendAudit({
      userId: authContext.userId,
      action: "SETTINGS_CHANGE",
      targetType: "device",
      targetId: id,
      meta: { forgotten: true },
    });
    return jsonOk({ ok: true as const });
  } catch (error) {
    return handleRouteError(error);
  }
}
