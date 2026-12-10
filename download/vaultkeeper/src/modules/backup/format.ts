// F6-04/F6-05 — Formato de backup/export versionado. El archivo se genera y
// se descifra SOLO en el cliente (ADR-08): la bóveda viaja como payload JSON
// cifrado con una contraseña de backup DEDICADA (Argon2id + AES-256-GCM,
// sobre v1) — la maestra jamás se incluye ni viaja (C-10). El checksum
// SHA-256 cubre el payload EN CLARO para detectar corrupción al restaurar.
import { deriveKek, newKdfParams } from "@/modules/crypto/kdf";
import { importDataKey, encryptToEnvelope, decryptFromEnvelope } from "@/modules/crypto/keys";
import { parseEnvelope, serializeEnvelope, type Envelope } from "@/modules/crypto/envelope";

export const BACKUP_FORMAT = "vaultkeeper-backup" as const;
export const BACKUP_VERSION = 1 as const;
/** AAD fijo del archivo: no depende de una bóveda (debe restaurarse en una nueva). */
export const BACKUP_AAD = "backup:v1" as const;

export interface BackupContainer {
  format: typeof BACKUP_FORMAT;
  version: number;
  createdAt: string;
  /** Parámetros KDF completos (KdfParams: alg/m/t/p/salt). */
  kdf: { alg: "argon2id"; m: number; t: number; p: number; salt: string };
  /** SHA-256 del payload JSON en claro (integridad del contenido). */
  checksum: string;
  /** Sobre v1 (serializeEnvelope) con AAD «backup:v1». */
  payloadEnc: string;
  itemCount: number;
}

export interface BackupPayload {
  items: {
    itemType: string;
    title: string;
    /** Payload JSON del tipo, verbatim (import lo re-cifra tal cual). */
    payload: string;
    favorite: boolean;
    tags: string[];
    categoryName: string | null;
    folderName: string | null;
    projectName: string | null;
  }[];
  tags: { name: string; color: string | null }[];
  projects: {
    name: string;
    description: string | null;
    repoUrl: string | null;
    techStack: string | null;
    path: string | null;
    notes: string | null;
    environments: {
      envType: string;
      customName: string | null;
      variables: {
        name: string;
        value: string;
        description: string | null;
        varType: string;
        classification: string;
        required: boolean;
      }[];
    }[];
  }[];
}

async function sha256HexClient(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function buildBackup(payload: BackupPayload, password: string): Promise<BackupContainer> {
  const payloadJson = JSON.stringify(payload);
  const kdf = newKdfParams();
  const kek = await deriveKek(password, kdf);
  const dataKey = await importDataKey(kek);
  const envelope = await encryptToEnvelope(dataKey, payloadJson, BACKUP_AAD, "backup");
  return {
    format: BACKUP_FORMAT,
    version: BACKUP_VERSION,
    createdAt: new Date().toISOString(),
    kdf,
    checksum: await sha256HexClient(payloadJson),
    payloadEnc: serializeEnvelope(envelope),
    itemCount: payload.items.length,
  };
}

export type OpenBackupResult = { ok: true; payload: BackupPayload } | { ok: false; reason: "wrong-password" | "corrupt" | "checksum" | "unsupported" };

export async function openBackup(container: BackupContainer, password: string): Promise<OpenBackupResult> {
  if (container.format !== BACKUP_FORMAT || container.version > BACKUP_VERSION) return { ok: false, reason: "unsupported" };
  let payloadJson: string;
  try {
    const kek = await deriveKek(password, { ...container.kdf, salt: container.kdf.salt });
    const dataKey = await importDataKey(kek);
    const envelope: Envelope = parseEnvelope(container.payloadEnc);
    payloadJson = await decryptFromEnvelope(dataKey, envelope, BACKUP_AAD);
  } catch {
    return { ok: false, reason: "wrong-password" };
  }
  const checksum = await sha256HexClient(payloadJson);
  if (checksum !== container.checksum) return { ok: false, reason: "checksum" };
  try {
    const parsed: unknown = JSON.parse(payloadJson);
    if (typeof parsed !== "object" || parsed === null || !Array.isArray((parsed as BackupPayload).items)) {
      return { ok: false, reason: "corrupt" };
    }
    return { ok: true, payload: parsed as BackupPayload };
  } catch {
    return { ok: false, reason: "corrupt" };
  }
}
