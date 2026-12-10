// F4-05 — Creación de proyectos (nombre cifrado en cliente, sobre v1 con AAD
// de colección «proj:<id>»). El CRUD completo con campos §10.1 llega en F5-01.
import { prisma } from "@/lib/prisma";
import { getAuthenticatedContext } from "@/lib/session";
import { jsonError, jsonOk, handleRouteError } from "@/lib/security/error-handler";
import { createNamedCollectionSchema } from "@/lib/validations/vault";
import { createCollection } from "@/lib/collections-server";

export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  try {
    const authContext = await getAuthenticatedContext();
    if (!authContext) return jsonError(401, "UNAUTHENTICATED");
    const body = createNamedCollectionSchema.parse(await request.json());
    // id único global: comprobar contra las tablas de colecciones + items
    const clash =
      (await prisma.project.findUnique({ where: { id: body.id }, select: { id: true } })) ??
      (await prisma.category.findUnique({ where: { id: body.id }, select: { id: true } })) ??
      (await prisma.folder.findUnique({ where: { id: body.id }, select: { id: true } })) ??
      (await prisma.tag.findUnique({ where: { id: body.id }, select: { id: true } }));
    if (clash) return jsonError(409, "ID_ALREADY_EXISTS");
    const result = await createCollection("projects", authContext, body.id, body.nameEnc, body.color);
    if (result.error) return jsonError(result.error.status, result.error.code);
    return jsonOk({ id: body.id }, 201);
  } catch (error) {
    return handleRouteError(error);
  }
}
