import { create } from "zustand";

type Theme = "dark" | "light";

interface ThemeState {
  theme: Theme;
  setTheme: (t: Theme) => void;
  toggle: () => void;
  init: () => void;
}

function apply(t: Theme) {
  if (typeof document === "undefined") return;
  document.documentElement.classList.toggle("light-theme", t === "light");
}

export const useThemeStore = create<ThemeState>((set, get) => ({
  theme: "dark",
  setTheme: (t) => {
    apply(t);
    try {
      localStorage.setItem("mv3-theme", t);
    } catch {}
    set({ theme: t });
  },
  toggle: () => get().setTheme(get().theme === "dark" ? "light" : "dark"),
  init: () => {
    if (typeof window === "undefined") return;
    const stored = (localStorage.getItem("mv3-theme") as Theme | null) ?? "dark";
    apply(stored);
    set({ theme: stored });
  },
}));
