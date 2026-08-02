let masked = false;

/** Ativa/desativa o mascaramento global de valores (Modo Cliente). */
export const setCurrencyMasking = (v: boolean) => {
  masked = v;
};

export const isCurrencyMasked = () => masked;

export const brl = (v: number | undefined | null) =>
  masked
    ? "R$ ••••"
    : new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v ?? 0);

/** Formata sempre com o valor real, ignorando o Modo Cliente (uso em editores). */
export const brlRaw = (v: number | undefined | null) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v ?? 0);

export const parseBRLInput = (s: string) => {
  const n = Number(s.replace(/\D/g, "")) / 100;
  return isNaN(n) ? 0 : n;
};
