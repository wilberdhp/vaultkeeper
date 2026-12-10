// F1-09 — Auditoría: listado con filtros (GET), verificación de cadena
// (GET ?verify=1) y eventos reportados por el cliente (POST, lista cerrada).
import { headers } from "next/headers";
import { prisma } from "@/lib/prisma";
import { getAuthenticatedContext } from "@/lib/session";
import { jsonError, jsonOk, handleRouteError } from "@/lib/security/error-handler";
import { clientAuditEventSchema } from "@/lib/validations/vault";
import { appendAudit, verifyAuditChain } from "@/lib/audit/service";
import { buildAuditRequestContext } from "@/lib/security/request-context";
import { CLIENT_REPORTABLE_ACTIONS, type AuditActionName } from "@/lib/audit/types";
import type { AuditEntryDto } from "@/types/vault";

export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  try {
    const authContext = await getAuthenticatedContext();
    if (!authContext) return jsonError(401, "UNAUTHENTICATED");

    const url = new URL(request.url);
    if (url.searchParams.get("verify") === "1") {
      return jsonOk(await verifyAuditChain());
    }
    const limitParam = Number(url.searchParams.get("limit") ?? "50");
    const take = Math.min(Math.max(Number.isFinite(limitParam) ? limitParam : 50, 1), 200);
    // F6-03 — Filtros por fecha (ISO), acción y tipo de objetivo.
    const from = url.searchParams.get("from");
    const to = url.searchParams.get("to");
    const action = url.searchParams.get("action");
    const targetType = url.searchParams.get("targetType");
    const entries = await prisma.securityAudit.findMany({
      where: {
        userId: authContext.userId,
        ...(from !== null && from !== "" ? { createdAt: { gte: new Date(from) } } : {}),
        ...(to !== null && to !== "" ? { createdAt: { lte: new Date(to) } } : {}),
        ...(action !== null && action !== "" ? { action: action as AuditActionName } : {}),
        ...(targetType !== null && targetType !== "" ? { targetType } : {}),
      },
      orderBy: [{ createdAt: "desc" }, { id: "desc" }],
      take,
    });
    const dtos: AuditEntryDto[] = entries.map((entry) => ({
      id: entry.id,
      action: entry.action,
      targetType: entry.targetType,
      targetId: entry.targetId,
      result: entry.result,
      meta: (entry.meta as AuditEntryDto["meta"]) ?? null,
      createdAt: entry.createdAt.toISOString(),
    }));
    return jsonOk({ entries: dtos });
  } catch (error) {
    return handleRouteError(error);
  }
}

export async function POST(request: Request): Promise<Response> {
  try {
    const authContext = await getAuthenticatedContext();
    if (!authContext) return jsonError(401, "UNAUTHENTICATED");

    const event = clientAuditEventSchema.parse(await request.json());
    if (!CLIENT_REPORTABLE_ACTIONS.includes(event.action as AuditActionName)) {
      return jsonError(403, "ACTION_NOT_REPORTABLE");
    }
    const headerList = await headers();
    await appendAudit(
      buildAuditRequestContext(headerList, {
        userId: authContext.userId,
        action: event.action,
        targetType: "vault",
        result: "SUCCESS",
        meta: event.meta,
      }),
    );
    return jsonOk({ ok: true }, 201);
  } catch (error) {
    return handleRouteError(error);
  }
}
