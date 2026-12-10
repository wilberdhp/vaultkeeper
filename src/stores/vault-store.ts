// Store en memoria de la bóveda desbloqueada — ARCHITECTURE.md §10.
// REGLA DURA (SEC-08, prohibición 3): nada de este store se persiste nunca en
// localStorage/sessionStorage/IndexedDB. La CryptoKey no es extraíble y vive
// solo mientras la bóveda está desbloqueada.
import { create } from "zustand";
import type { VaultMeta } from "@/types/vault";

export type VaultStatus = "locked" | "unlocking" | "unlocked" | "error";

interface VaultState {
  status: VaultStatus;
  meta: VaultMeta | null;
  /** Clave de datos AES-GCM no extraíble — solo memoria. */
  dataKey: CryptoKey | null;
  error: string | null;
  setStatus: (status: VaultStatus) => void;
  setMeta: (meta: VaultMeta) => void;
  unlock: (meta: VaultMeta, dataKey: CryptoKey) => void;
  lock: () => void;
  setError: (message: string) => void;
}

export const useVaultStore = create<VaultState>((set) => ({
  status: "locked",
  meta: null,
  dataKey: null,
  error: null,
  setStatus: (status) => set({ status }),
  setMeta: (meta) => set({ meta }),
  unlock: (meta, dataKey) => set({ status: "unlocked", meta, dataKey, error: null }),
  // lock(): anula las referencias a la clave y vacía el estado (SEC-10).
  lock: () => set({ status: "locked", meta: null, dataKey: null, error: null }),
  setError: (message) => set({ status: "error", error: message }),
}));
