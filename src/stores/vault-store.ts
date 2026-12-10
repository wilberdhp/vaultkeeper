// Store en memoria de la bóveda desbloqueada — ARCHITECTURE.md §10.
// REGLA DURA (SEC-08, prohibición 3): nada de este store se persiste nunca en
// localStorage/sessionStorage/IndexedDB. La CryptoKey no es extraíble y vive
// solo mientras la bóveda está desbloqueada.
import { create } from "zustand";
import type { VaultKeyDto, VaultMeta, VersionDto } from "@/types/vault";
import type {
  DecryptedCategory,
  DecryptedEnvironment,
  DecryptedEnvVar,
  DecryptedFolder,
  DecryptedProject,
  DecryptedTag,
  VaultItemDecrypted,
} from "./vault-types";
import { fetchVaultBundle, ApiError } from "@/lib/client/api";
import { hydrateBundle } from "@/modules/vault/hydrate";

export type VaultStatus = "locked" | "unlocking" | "unlocked" | "error";

interface VaultState {
  status: VaultStatus;
  meta: VaultMeta | null;
  /** Clave de datos AES-GCM no extraíble — solo memoria. */
  dataKey: CryptoKey | null;
  /** Identificador público de la VDK activa (va en los sobres de datos). */
  keyId: string | null;
  /** Datos descifrados en memoria. */
  items: VaultItemDecrypted[];
  categories: DecryptedCategory[];
  folders: DecryptedFolder[];
  tags: DecryptedTag[];
  projects: DecryptedProject[];
  environments: DecryptedEnvironment[];
  envVars: DecryptedEnvVar[];
  /** Claves envueltas (F6: rotación de maestra/regeneración de recuperación). */
  keys: VaultKeyDto[];
  /** Versiones SIN descifrar (se abren bajo demanda en el historial). */
  versions: VersionDto[];
  corruptCount: number;
  hydrated: boolean;
  refreshing: boolean;

  unlock: (meta: VaultMeta, dataKey: CryptoKey, keyId: string) => void;
  /** Descarga el bundle y descifra todo en memoria (ADR-05). */
  refresh: () => Promise<void>;
  /** Anula la clave y vacía TODO el estado (SEC-10). */
  lock: () => void;
}

const emptyData = {
  items: [] as VaultItemDecrypted[],
  categories: [] as DecryptedCategory[],
  folders: [] as DecryptedFolder[],
  tags: [] as DecryptedTag[],
  projects: [] as DecryptedProject[],
  environments: [] as DecryptedEnvironment[],
  envVars: [] as DecryptedEnvVar[],
  keys: [] as VaultKeyDto[],
  versions: [] as VersionDto[],
  corruptCount: 0,
};

export const useVaultStore = create<VaultState>((set, get) => ({
  status: "locked",
  meta: null,
  dataKey: null,
  keyId: null,
  ...emptyData,
  hydrated: false,
  refreshing: false,

  unlock: (meta, dataKey, keyId) =>
    set({ status: "unlocked", meta, dataKey, keyId, hydrated: false }),

  refresh: async () => {
    const { dataKey, refreshing, status } = get();
    if (dataKey === null || refreshing || status !== "unlocked") return;
    set({ refreshing: true });
    try {
      const bundle = await fetchVaultBundle();
      const activeKey = bundle.keys.find((k) => k.keyType === "PASSWORD" && k.status === "ACTIVE");
      const hydrated = await hydrateBundle(bundle, dataKey);
      set({
        meta: bundle.vault,
        keyId: activeKey?.keyId ?? get().keyId,
        keys: bundle.keys,
        items: hydrated.items,
        categories: hydrated.categories,
        folders: hydrated.folders,
        tags: hydrated.tags,
        projects: hydrated.projects,
        environments: hydrated.environments,
        envVars: hydrated.envVars,
        versions: bundle.versions,
        corruptCount: hydrated.corruptCount,
        hydrated: true,
        refreshing: false,
      });
    } catch (error) {
      set({ refreshing: false });
      if (error instanceof ApiError && error.status === 401) {
        get().lock();
        return;
      }
      throw error;
    }
  },

  lock: () =>
    set({
      status: "locked",
      meta: null,
      dataKey: null,
      keyId: null,
      ...emptyData,
      hydrated: false,
      refreshing: false,
    }),
}));
