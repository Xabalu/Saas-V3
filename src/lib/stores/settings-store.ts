import { create } from "zustand";

export type StartupStagePref = "ask" | "always" | "never";

export interface AppSettings {
  /** Modo Cliente já ligado ao abrir o sistema. */
  clientModeOnStartup: boolean;
  /** Religa o Modo Cliente sozinho depois de desativado. */
  clientModeAutoReenable: boolean;
  /** Segundos até religar o Modo Cliente. */
  clientModeDelay: number;
  /** Comportamento ao abrir o sistema em relação ao Modo Palco. */
  startupStage: StartupStagePref;
  /** Custo operacional estimado por cliente (R$/mês) — usado na margem dos relatórios. */
  operationalCostPerClient: number;
}

export const DEFAULT_SETTINGS: AppSettings = {
  clientModeOnStartup: true,
  clientModeAutoReenable: true,
  clientModeDelay: 15,
  startupStage: "ask",
  operationalCostPerClient: 0,
};

const KEY = "mv3-settings";

interface SettingsState extends AppSettings {
  loaded: boolean;
  init: () => void;
  set: <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => void;
  reset: () => void;
}

function persist(s: AppSettings) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {}
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  ...DEFAULT_SETTINGS,
  loaded: false,
  init: () => {
    if (typeof window === "undefined") return;
    let stored: Partial<AppSettings> = {};
    try {
      stored = JSON.parse(localStorage.getItem(KEY) ?? "{}") ?? {};
    } catch {}
    set({ ...DEFAULT_SETTINGS, ...stored, loaded: true });
  },
  set: (key, value) => {
    set({ [key]: value } as any);
    const {
      clientModeOnStartup,
      clientModeAutoReenable,
      clientModeDelay,
      startupStage,
      operationalCostPerClient,
    } = get();
    persist({
      clientModeOnStartup,
      clientModeAutoReenable,
      clientModeDelay,
      startupStage,
      operationalCostPerClient,
    });
  },
  reset: () => {
    set({ ...DEFAULT_SETTINGS });
    persist(DEFAULT_SETTINGS);
  },
}));
