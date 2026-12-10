// F2-10 — Renombrado y eliminación de carpetas (regla de no-vacío).
import { getAuthenticatedContext } from "@/lib/session";
import { jsonError, jsonOk, handleRouteError } from "@/lib/security/error-handler";
import { renameNamedCollectionSchema } from "@/lib/validations/vault";
import { deleteCollection, updateCollection } from "@/lib/collections-server";

export const dynamic = "force-dynamic";

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, { params }: RouteParams): Promise<Response> {
  try {
    const authContext = await getAuthenticatedContext();
    if (!authContext) return jsonError(401, "UNAUTHENTICATED");
    const { id } = await params;
    const body = renameNamedCollectionSchema.parse(await request.json());
    const result = await updateCollection("folders", authContext, id, body.nameEnc, body.color);
    if (result.error) return jsonError(result.error.status, result.error.code);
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
    const result = await deleteCollection("folders", authContext, id);
    if (result.error) return jsonError(result.error.status, result.error.code);
    return jsonOk({ ok: true as const });
  } catch (error) {
    return handleRouteError(error);
  }
}
