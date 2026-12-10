// Estado de inicialización (público, sin secretos): solo expone si ya existe
// el propietario. Rate limitado para no servir de oracle de enumeración.
import { headers } from "next/headers";
import { prisma } from "@/lib/prisma";
import { jsonOk, handleRouteError } from "@/lib/security/error-handler";
import { clientKey, rateLimit } from "@/lib/security/rate-limit";

export const dynamic = "force-dynamic";

export async function GET(): Promise<ReturnType<typeof jsonOk<{ initialized: boolean }>>> {
  try {
    const headerList = await headers();
    const limit = rateLimit(clientKey("/api/v1/setup/status", headerList.get("x-forwarded-for")), 30, 60);
    if (!limit.allowed) return jsonOk({ initialized: true }); // no revelar más de lo necesario
    const count = await prisma.user.count();
    return jsonOk({ initialized: count > 0 });
  } catch (error) {
    return handleRouteError(error);
  }
}
