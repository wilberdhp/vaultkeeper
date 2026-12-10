// Flujos de bóveda de alto nivel — CRYPTOGRAPHY.md §6–§9.
// Todos son funciones puras del cliente: la contraseña maestra y las claves
// nunca salen del proceso que las usa.
import { CRYPTO_VERSION, type Envelope } from "./envelope";
import {
  decryptFromEnvelope,
  encryptToEnvelope,
  generateDataKey,
  importDataKey,
  unwrapDataKey,
  wrapDataKey,
  type WrappedKey,
} from "./keys";
import { deriveKek } from "./kdf";
import { generateRecoveryKeyBytes, formatRecoveryKey } from "./recovery";
import { aadForWrappedKey } from "./aad";
import { randomBytes } from "./random";
import { toHex } from "./base64";

export class WrongMasterPasswordError extends Error {
  constructor() {
    super("contraseña maestra incorrecta");
    this.name = "WrongMasterPasswordError";
  }
}

export interface VaultKeyMaterial {
  /** Identificador público de la VDK (aparece en todos los sobres de datos). */
  keyId: string;
  /** VDK en claro — SOLO durante la operación; el almacenamiento persistente
   * prohibido. Tras importarla como CryptoKey no extraíble, se descarta. */
  vdkRaw: Uint8Array;
  /** VDK lista para cifrar/descifrar en el cliente (no extraíble). */
  dataKey: CryptoKey;
  /** Envoltura bajo la contraseña maestra (se envía al servidor). */
  passwordWrapped: WrappedKey;
  /** Envoltura bajo la clave de recuperación (se envía al servidor). */
  recoveryWrapped: WrappedKey;
  /** Clave de recuperación formateada — se muestra UNA vez al propietario. */
  recoveryKeyFormatted: string;
}

export interface CreateVaultResult {
  vaultId: string;
  material: VaultKeyMaterial;
}

/** §6 — Creación de la bóveda: genera VDK, envuelve bajo la maestra y bajo la
 * clave de recuperación. `vaultId` se genera aquí para poder construir los
 * AAD antes de que exista la fila en el servidor. */
export async function createVaultKeyMaterial(masterPassword: string): Promise<CreateVaultResult> {
  const vaultId = crypto.randomUUID();
  const vdkRaw = generateDataKey();
  const keyId = toHex(randomBytes(8));
  const dataKey = await importDataKey(vdkRaw);

  const passwordWrapped = await wrapDataKey(vdkRaw, keyId, "PASSWORD", masterPassword, vaultId);
  const recoveryBytes = generateRecoveryKeyBytes();
  const recoveryKeyFormatted = formatRecoveryKey(recoveryBytes);
  const recoveryWrapped = await wrapDataKey(
    vdkRaw,
    keyId,
    "RECOVERY",
    recoveryKeyFormatted,
    vaultId,
  );

  return {
    vaultId,
    material: { keyId, vdkRaw, dataKey, passwordWrapped, recoveryWrapped, recoveryKeyFormatted },
  };
}

export interface UnlockInput {
  masterPassword?: string;
  recoveryKey?: string;
  vaultId: string;
  passwordWrapped: WrappedKey;
  /** Envoltura de recuperación del bundle (necesaria solo para desbloquear
   * por esa vía; puede no existir en bóvedas migradas). */
  recoveryWrapped?: WrappedKey | null;
}

export interface UnlockResult {
  dataKey: CryptoKey;
  keyId: string;
  /** Vía por la que se desbloqueó (auditado por el cliente, CRYPTOGRAPHY.md §9). */
  via: "PASSWORD" | "RECOVERY";
}

/** §7/§9 — Desbloqueo: desenvuelve la VDK con la maestra o con la clave de
 * recuperación y la importa como CryptoKey no extraíble. */
export async function unlockVault(input: UnlockInput): Promise<UnlockResult> {
  const usingRecovery = input.recoveryKey !== undefined && input.recoveryKey !== "";
  try {
    if (usingRecovery) {
      if (!input.recoveryWrapped) {
        throw new Error("esta bóveda no tiene envoltura de recuperación disponible");
      }
      const vdkRaw = await unwrapDataKey(
        input.recoveryWrapped,
        input.recoveryKey as string,
        input.vaultId,
      );
      const dataKey = await importDataKey(vdkRaw);
      return { dataKey, keyId: input.passwordWrapped.keyId, via: "RECOVERY" };
    }
    const vdkRaw = await unwrapDataKey(
      input.passwordWrapped,
      input.masterPassword as string,
      input.vaultId,
    );
    const dataKey = await importDataKey(vdkRaw);
    return { dataKey, keyId: input.passwordWrapped.keyId, via: "PASSWORD" };
  } catch (error) {
    if (error instanceof Error && error.name === "WrongKeyError") {
      throw new WrongMasterPasswordError();
    }
    throw error;
  }
}

/** §8 — Cambio de contraseña maestra: verifica la actual, re-envuelve la MISMA
 * VDK con nueva salt; los items nunca se re-cifran. */
export async function rotateMasterPassword(input: {
  vaultId: string;
  currentMasterPassword: string;
  newMasterPassword: string;
  passwordWrapped: WrappedKey;
}): Promise<{ newWrapped: WrappedKey }> {
  const vdkRaw = await unwrapDataKey(input.passwordWrapped, input.currentMasterPassword, input.vaultId).catch(
    () => {
      throw new WrongMasterPasswordError();
    },
  );
  const newWrapped = await wrapDataKey(
    vdkRaw,
    input.passwordWrapped.keyId,
    "PASSWORD",
    input.newMasterPassword,
    input.vaultId,
  );
  return { newWrapped };
}

/** §9 — Regeneración de la clave de recuperación: exige la maestra, genera una
 * nueva clave y re-envuelve la VDK por esa vía. La anterior deja de valer. */
export async function rotateRecoveryKey(input: {
  vaultId: string;
  masterPassword: string;
  passwordWrapped: WrappedKey;
}): Promise<{ newWrapped: WrappedKey; recoveryKeyFormatted: string }> {
  const vdkRaw = await unwrapDataKey(input.passwordWrapped, input.masterPassword, input.vaultId).catch(
    () => {
      throw new WrongMasterPasswordError();
    },
  );
  const recoveryKeyFormatted = formatRecoveryKey(generateRecoveryKeyBytes());
  const newWrapped = await wrapDataKey(
    vdkRaw,
    input.passwordWrapped.keyId,
    "RECOVERY",
    recoveryKeyFormatted,
    input.vaultId,
  );
  return { newWrapped, recoveryKeyFormatted };
}

/** Verificación local de coherencia de una envoltura respecto a su AAD (uso en
 * la UI de setup antes de enviar nada). */
export function wrappedKeyAadMatches(wrapped: WrappedKey, vaultId: string): boolean {
  const expected = aadForWrappedKey({ vaultId, recordId: wrapped.keyId }, wrapped.keyType);
  return wrapped.envelope.aad === expected;
}

export type { Envelope, WrappedKey };
export { CRYPTO_VERSION };
export { encryptToEnvelope, decryptFromEnvelope, importDataKey };
export { deriveKek };
