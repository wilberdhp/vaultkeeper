// F6-07 — Preferencias de UI del usuario (tema/idioma/notificaciones).
// Datos NO sensibles; el store solo las mantiene en memoria mientras la
// pestaña vive y se sincronizan con el servidor (user.preferences).
import { create } from "zustand";
import { fetchPreferences, patchPreferences, type UserPreferences } from "@/lib/client/api";

interface PreferencesState {
  theme: UserPreferences["theme"];
  locale: UserPreferences["locale"];
  notifications: boolean;
  loaded: boolean;
  /** Descarga las preferencias del servidor y las aplica (tema/idioma). */
  hydrate: () => Promise<void>;
  update: (patch: Partial<UserPreferences>) => Promise<void>;
}

function applyTheme(theme: UserPreferences["theme"]): void {
  if (typeof document === "undefined") return;
  if (theme === "system") {
    delete document.documentElement.dataset.theme;
  } else {
    document.documentElement.dataset.theme = theme;
  }
}

export const usePreferencesStore = create<PreferencesState>((set, get) => ({
  theme: "system",
  locale: "es",
  notifications: true,
  loaded: false,

  hydrate: async () => {
    if (get().loaded) return;
    try {
      const { preferences } = await fetchPreferences();
      set({ ...preferences, loaded: true });
      applyTheme(preferences.theme);
    } catch {
      // sin sesión o error: quedan los defaults (no bloquea la UI)
    }
  },

  update: async (patch) => {
    const { preferences } = await patchPreferences(patch);
    set({ ...preferences, loaded: true });
    applyTheme(preferences.theme);
  },
}));
