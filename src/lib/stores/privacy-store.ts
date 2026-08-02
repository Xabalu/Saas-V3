import { create } from "zustand";
import { setCurrencyMasking } from "../utils/currency";

interface PrivacyState {
  privacy: boolean;
  setPrivacy: (v: boolean) => void;
  toggle: () => void;
  init: () => void;
}

function apply(v: boolean) {
  setCurrencyMasking(v);
  if (typeof document === "undefined") return;
  document.documentElement.classList.toggle("privacy-mode", v);
}

export const usePrivacyStore = create<PrivacyState>((set, get) => ({
  privacy: false,
  setPrivacy: (v) => {
    apply(v);
    try {
      localStorage.setItem("mv3-privacy", v ? "1" : "0");
    } catch {}
    set({ privacy: v });
  },
  toggle: () => get().setPrivacy(!get().privacy),
  init: () => {
    if (typeof window === "undefined") return;
    const v = localStorage.getItem("mv3-privacy") === "1";
    apply(v);
    set({ privacy: v });
  },
}));
