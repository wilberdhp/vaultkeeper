// Helpers de servidor para las rutas de Mi Bóveda (F2): contexto de bóveda y
// validación Zero-Knowledge de sobres de datos (estructura + AAD + keyId).
import type { Vault } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { AuthenticatedContext } from "@/lib/session";
import { aadForItem } from "@/modules/crypto/aad";
import { assertDataEnvelope, type Envelope } from "@/modules/crypto/envelope";

export interface VaultContext {
  vault: Vault;
  activeKeyId: string;
}

export async function getVaultContext(authContext: AuthenticatedContext): Promise<VaultContext | null> {
  const vault = await prisma.vault.findUnique({
    where: { userId: authContext.userId },
    include: { keys: { where: { keyType: "PASSWORD", status: "ACTIVE" }, take: 1 } },
  });
  const activeKey = vault?.keys[0];
  if (!vault || !activeKey) return null;
  return { vault, activeKeyId: activeKey.keyId };
}

/** Valida un sobre de DATOS contra la bóveda, el registro y la clave activa. */
export function validateDataEnvelope(
  envelope: Envelope,
  vaultId: string,
  recordId: string,
  activeKeyId: string,
): string | null {
  try {
    assertDataEnvelope(envelope);
  } catch {
    return "ENVELOPE_STRUCTURE";
  }
  const expectedAad = aadForItem({ vaultId, recordId });
  if (envelope.aad !== expectedAad) return "AAD_MISMATCH";
  if (envelope.keyId !== activeKeyId) return "KEY_ID_MISMATCH";
  return null;
}
