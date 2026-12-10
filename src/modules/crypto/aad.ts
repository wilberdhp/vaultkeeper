// Datos adicionales autenticados (AAD) — CRYPTOGRAPHY.md §5.
// Vinculan cada sobre a su bóveda, registro y tipo: un sobre válido movido a
// otro registro no descifra (amenaza T12 de SECURITY.md).

export interface AadContext {
  vaultId: string;
  /** id del registro (item, variable, versión, clave envuelta). */
  recordId: string;
  /** versión del esquema de AAD. */
  aadVersion?: 1;
}

const V = 1;

export function aadForItem({ vaultId, recordId }: AadContext): string {
  return `vk:v${V}:vault:${vaultId}:item:${recordId}`;
}

export function aadForEnvVar({ vaultId, recordId }: AadContext): string {
  return `vk:v${V}:vault:${vaultId}:envvar:${recordId}`;
}

export function aadForSecretVersion({ vaultId, recordId }: AadContext): string {
  return `vk:v${V}:vault:${vaultId}:sversion:${recordId}`;
}

export function aadForWrappedKey(
  { vaultId, recordId }: AadContext,
  wrapType: "PASSWORD" | "RECOVERY",
): string {
  return `vk:v${V}:vault:${vaultId}:vkey:${recordId}:wrap:${wrapType}`;
}

export function aadForBackup({ vaultId, recordId }: AadContext): string {
  return `vk:v${V}:backup:${vaultId}:${recordId}`;
}

/** Valida que un AAD pertenezca a la bóveda y tipo esperados (uso del servidor
 * para rechazar sobres mal dirigidos; la verificación criptográfica real la
 * hace la etiqueta GCM en el cliente). */
export function isAadFor(
  aad: string,
  expected: string,
): boolean {
  return aad === expected;
}
