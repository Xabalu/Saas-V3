import { create } from "zustand";

interface OperatorState {
  operator: string;
  operators: string[];
  setOperator: (name: string) => void;
  addOperator: (name: string) => void;
  init: () => void;
}

const DEFAULTS = ["Bruno", "Ana", "Carlos"];

export const useOperatorStore = create<OperatorState>((set, get) => ({
  operator: DEFAULTS[0],
  operators: DEFAULTS,
  setOperator: (name) => {
    try {
      localStorage.setItem("mv3-operator", name);
    } catch {}
    set({ operator: name });
  },
  addOperator: (name) => {
    const list = Array.from(new Set([...get().operators, name]));
    try {
      localStorage.setItem("mv3-operators", JSON.stringify(list));
    } catch {}
    set({ operators: list });
  },
  init: () => {
    if (typeof window === "undefined") return;
    try {
      const stored = localStorage.getItem("mv3-operators");
      const list = stored ? (JSON.parse(stored) as string[]) : DEFAULTS;
      const current = localStorage.getItem("mv3-operator") ?? list[0];
      set({ operators: list, operator: current });
    } catch {}
  },
}));
