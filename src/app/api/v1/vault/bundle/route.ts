// F1-07 — Bundle de desbloqueo (ADR-05): una sola petición con las claves
// envueltas y (en Fase 2+) todos los ciphertexts. Solo sesión válida.
import { prisma } from "@/lib/prisma";
import { getAuthenticatedContext } from "@/lib/session";
import { jsonError, jsonOk, handleRouteError } from "@/lib/security/error-handler";
import type { VaultBundle, VaultKeyDto } from "@/types/vault";
import type { KdfParams } from "@/modules/crypto/kdf";

export const dynamic = "force-dynamic";

export async function GET(): Promise<Response> {
  try {
    const authContext = await getAuthenticatedContext();
    if (!authContext) return jsonError(401, "UNAUTHENTICATED");

    const vault = await prisma.vault.findUnique({
      where: { userId: authContext.userId },
      include: { keys: { where: { status: "ACTIVE" }, orderBy: { createdAt: "asc" } } },
    });
    if (!vault) return jsonError(404, "VAULT_NOT_FOUND");

    const keys: VaultKeyDto[] = vault.keys.map((key) => ({
      keyId: key.keyId,
      keyType: key.keyType,
      status: key.status,
      wrapped: key.wrapped,
      kdfParams: key.kdfParams as unknown as KdfParams,
      createdAt: key.createdAt.toISOString(),
    }));

    const bundle: VaultBundle = {
      vault: {
        vaultId: vault.id,
        cryptoVersion: vault.cryptoVersion,
        autoLockMinutes: vault.autoLockMinutes,
        clipboardSeconds: vault.clipboardSeconds,
      },
      keys,
      items: [],
      projects: [],
      envVars: [],
      versions: [],
    };
    return jsonOk(bundle);
  } catch (error) {
    return handleRouteError(error);
  }
}
