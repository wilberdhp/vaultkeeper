// F4-05 — Renombrado y eliminación de proyectos (no-vacío: no se elimina si
// tiene registros asociados; la baja real es desasignar el FK en los items).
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
    const result = await updateCollection("projects", authContext, id, body.nameEnc, body.color);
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
    const result = await deleteCollection("projects", authContext, id);
    if (result.error) return jsonError(result.error.status, result.error.code);
    return jsonOk({ ok: true as const });
  } catch (error) {
    return handleRouteError(error);
  }
}
