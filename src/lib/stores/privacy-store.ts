import { create } from "zustand";
import { setCurrencyMasking } from "../utils/currency";

interface PrivacyState {
  privacy: boolean;
  /** Segundos restantes para o Modo Cliente religar sozinho (0 = sem contagem). */
  countdown: number;
  setPrivacy: (v: boolean) => void;
  toggle: () => void;
  init: () => void;
}

let autoConfig = { enabled: false, delay: 15 };
let timer: ReturnType<typeof setInterval> | null = null;

/** Configura o religamento automático (usado pelas Configurações). */
export const configureAutoReenable = (enabled: boolean, delay: number) => {
  autoConfig = { enabled, delay: Math.max(3, Math.round(delay)) };
};

function clearTimer() {
  if (timer) clearInterval(timer);
  timer = null;
}

function apply(v: boolean) {
  setCurrencyMasking(v);
  if (typeof document === "undefined") return;
  document.documentElement.classList.toggle("privacy-mode", v);
}

export const usePrivacyStore = create<PrivacyState>((set, get) => ({
  privacy: false,
  countdown: 0,
  setPrivacy: (v) => {
    apply(v);
    try {
      localStorage.setItem("mv3-privacy", v ? "1" : "0");
    } catch {}
    clearTimer();
    set({ privacy: v, countdown: 0 });

    if (!v && autoConfig.enabled && typeof window !== "undefined") {
      let left = autoConfig.delay;
      set({ countdown: left });
      timer = setInterval(() => {
        left -= 1;
        if (left <= 0) {
          clearTimer();
          get().setPrivacy(true);
        } else {
          set({ countdown: left });
        }
      }, 1000);
    }
  },
  toggle: () => get().setPrivacy(!get().privacy),
  init: () => {
    if (typeof window === "undefined") return;
    const v = localStorage.getItem("mv3-privacy") === "1";
    apply(v);
    set({ privacy: v, countdown: 0 });
  },
}));
