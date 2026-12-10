// F6-02 — Dispositivos autorizados. El hook de sesión registra el dispositivo
// (fingerprint = SHA-256 de UA normalizado; nombre cifrado con clave de
// servidor). Aquí se listan (nombres descifrados en servidor: son metadatos
// de dispositivo, no secretos de bóveda), se marca la confianza y se olvida.
import { prisma } from "@/lib/prisma";
import { getAuthenticatedContext } from "@/lib/session";
import { jsonError, jsonOk, handleRouteError } from "@/lib/security/error-handler";
import { serverDecrypt } from "@/lib/server-key";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  try {
    const authContext = await getAuthenticatedContext();
    if (!authContext) return jsonError(401, "UNAUTHENTICATED");
    const devices = await prisma.device.findMany({
      where: { userId: authContext.userId },
      orderBy: { lastSeenAt: "desc" },
    });
    return jsonOk({
      devices: devices.map((device) => {
        let name = device.platform ?? "Dispositivo";
        try {
          name = serverDecrypt(device.nameEnc);
        } catch {
          // nombre ilegible: se muestra la plataforma
        }
        return {
          id: device.id,
          name,
          platform: device.platform,
          trusted: device.trusted,
          firstSeenAt: device.firstSeenAt.toISOString(),
          lastSeenAt: device.lastSeenAt.toISOString(),
        };
      }),
    });
  } catch (error) {
    return handleRouteError(error);
  }
}
