// Hidratación del bundle: descifra TODO en el cliente (ADR-05). Registros
// individuales que fallen se aíslan y se cuentan — nunca aborta la bóveda.
import { decryptFromEnvelope } from "@/modules/crypto/keys";
import { parseEnvelope } from "@/modules/crypto/envelope";
import { aadForItem } from "@/modules/crypto/aad";
import { parsePayload, type ItemType } from "@/modules/vault/item-payloads";
import type { VaultBundle } from "@/types/vault";
import type {
  DecryptedCategory,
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

  // F4-05 — Proyectos (nombre cifrado; AAD con el prefijo «proj» de colecciones).
  const projects: DecryptedProject[] = [];
  for (const dto of bundle.projects) {
    try {
      const aad = aadForItem({ vaultId, recordId: `proj:${dto.id}` });
      const name = await decryptFromEnvelope(dataKey, parseEnvelope(dto.nameEnc), aad);
      projects.push({ id: dto.id, name, createdAt: new Date(dto.createdAt) });
    } catch {
      corruptCount += 1;
    }
  }

  items.sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime());
  return { items, categories, folders, tags, projects, corruptCount };
}
