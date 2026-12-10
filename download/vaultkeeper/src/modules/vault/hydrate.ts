// Hidratación del bundle: descifra TODO en el cliente (ADR-05). Registros
// individuales que fallen se aíslan y se cuentan — nunca aborta la bóveda.
import { decryptFromEnvelope } from "@/modules/crypto/keys";
import { parseEnvelope } from "@/modules/crypto/envelope";
import { aadForItem } from "@/modules/crypto/aad";
import { parsePayload, type ItemType } from "@/modules/vault/item-payloads";
import type { VaultBundle } from "@/types/vault";
import type {
  DecryptedCategory,
  DecryptedEnvironment,
  DecryptedEnvVar,
  DecryptedFolder,
  DecryptedProject,
  DecryptedTag,
  VaultItemDecrypted,
} from "@/stores/vault-types";

export interface HydratedVaultData {
  items: VaultItemDecrypted[];
  categories: DecryptedCategory[];
  folders: DecryptedFolder[];
  tags: DecryptedTag[];
  projects: DecryptedProject[];
  environments: DecryptedEnvironment[];
  envVars: DecryptedEnvVar[];
  /** Registros que no pudieron descifrarse (dañados o AAD incorrecto). */
  corruptCount: number;
}

export async function hydrateBundle(bundle: VaultBundle, dataKey: CryptoKey): Promise<HydratedVaultData> {
  const vaultId = bundle.vault.vaultId;
  let corruptCount = 0;

  const items: VaultItemDecrypted[] = [];
  for (const dto of bundle.items) {
    try {
      const aad = aadForItem({ vaultId, recordId: dto.id });
      const title = await decryptFromEnvelope(dataKey, parseEnvelope(dto.titleEnc), aad);
      const payloadRaw = await decryptFromEnvelope(dataKey, parseEnvelope(dto.payloadEnc), aad);
      const payload = parsePayload(dto.itemType as ItemType, payloadRaw);
      items.push({
        id: dto.id,
        itemType: dto.itemType as ItemType,
        title,
        payload,
        favorite: dto.favorite,
        categoryId: dto.categoryId,
        folderId: dto.folderId,
        projectId: dto.projectId,
        tagIds: dto.tagIds,
        lastPasswordChange: dto.lastPasswordChange ? new Date(dto.lastPasswordChange) : null,
        expiresAt: dto.expiresAt ? new Date(dto.expiresAt) : null,
        createdAt: new Date(dto.createdAt),
        updatedAt: new Date(dto.updatedAt),
        deleted: dto.deleted,
        deletedAt: dto.deletedAt ? new Date(dto.deletedAt) : null,
      });
    } catch {
      corruptCount += 1;
    }
  }

  const categories: DecryptedCategory[] = [];
  for (const dto of bundle.categories) {
    try {
      let name: string | null = null;
      if (dto.nameEnc !== null) {
        const aad = aadForItem({ vaultId, recordId: `cat:${dto.id}` });
        name = await decryptFromEnvelope(dataKey, parseEnvelope(dto.nameEnc), aad);
      }
      categories.push({
        id: dto.id,
        systemKey: dto.systemKey,
        name,
        sortOrder: dto.sortOrder,
      });
    } catch {
      corruptCount += 1;
    }
  }

  const folders: DecryptedFolder[] = [];
  for (const dto of bundle.folders) {
    try {
      const aad = aadForItem({ vaultId, recordId: `folder:${dto.id}` });
      const name = await decryptFromEnvelope(dataKey, parseEnvelope(dto.nameEnc), aad);
      folders.push({ id: dto.id, name, createdAt: new Date(dto.createdAt) });
    } catch {
      corruptCount += 1;
    }
  }

  const tags: DecryptedTag[] = [];
  for (const dto of bundle.tags) {
    try {
      const aad = aadForItem({ vaultId, recordId: `tag:${dto.id}` });
      const name = await decryptFromEnvelope(dataKey, parseEnvelope(dto.nameEnc), aad);
      tags.push({ id: dto.id, name, color: dto.color });
    } catch {
      corruptCount += 1;
    }
  }

  // F4-05/F5-01 — Proyectos: campos §10.1, todos cifrados con AAD `proj:<id>`.
  const projects: DecryptedProject[] = [];
  for (const dto of bundle.projects) {
    try {
      const aad = aadForItem({ vaultId, recordId: `proj:${dto.id}` });
      const name = await decryptFromEnvelope(dataKey, parseEnvelope(dto.nameEnc), aad);
      const optional = async (enc: string | null): Promise<string | null> =>
        enc === null ? null : decryptFromEnvelope(dataKey, parseEnvelope(enc), aad);
      const [description, repoUrl, techStack, path, notes] = await Promise.all([
        optional(dto.descriptionEnc),
        optional(dto.repoUrlEnc),
        optional(dto.techStackEnc),
        optional(dto.pathEnc),
        optional(dto.notesEnc),
      ]);
      projects.push({
        id: dto.id,
        name,
        description,
        repoUrl,
        techStack,
        path,
        notes,
        createdAt: new Date(dto.createdAt),
      });
    } catch {
      corruptCount += 1;
    }
  }

  // F5-02 — Entornos por proyecto (CUSTOM porta customNameEnc con AAD `env:<id>`).
  const environments: DecryptedEnvironment[] = [];
  for (const dto of bundle.environments) {
    try {
      let customName: string | null = null;
      if (dto.customNameEnc !== null) {
        const aad = aadForItem({ vaultId, recordId: `env:${dto.id}` });
        customName = await decryptFromEnvelope(dataKey, parseEnvelope(dto.customNameEnc), aad);
      }
      environments.push({
        id: dto.id,
        projectId: dto.projectId,
        envType: dto.envType,
        customName,
        createdAt: new Date(dto.createdAt),
      });
    } catch {
      corruptCount += 1;
    }
  }

  // F5-03 — Variables (nombre, valor y descripción SIEMPRE cifrados, AAD `var:<id>`).
  const envVars: DecryptedEnvVar[] = [];
  for (const dto of bundle.envVars) {
    try {
      const aad = aadForItem({ vaultId, recordId: `var:${dto.id}` });
      const [name, value] = await Promise.all([
        decryptFromEnvelope(dataKey, parseEnvelope(dto.nameEnc), aad),
        decryptFromEnvelope(dataKey, parseEnvelope(dto.valueEnc), aad),
      ]);
      const description =
        dto.descriptionEnc === null ? null : decryptFromEnvelope(dataKey, parseEnvelope(dto.descriptionEnc), aad);
      envVars.push({
        id: dto.id,
        environmentId: dto.environmentId,
        name,
        value,
        description: await description,
        varType: dto.varType,
        classification: dto.classification,
        required: dto.required,
        status: dto.status,
        rotatedAt: dto.rotatedAt !== null ? new Date(dto.rotatedAt) : null,
        createdAt: new Date(dto.createdAt),
        updatedAt: new Date(dto.updatedAt),
      });
    } catch {
      corruptCount += 1;
    }
  }

  items.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
  return { items, categories, folders, tags, projects, environments, envVars, corruptCount };
}
