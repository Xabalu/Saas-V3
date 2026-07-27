export const brl = (v: number | undefined | null) =>
  new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(v ?? 0);

export const parseBRLInput = (s: string) => {
  const n = Number(s.replace(/\D/g, "")) / 100;
  return isNaN(n) ? 0 : n;
};
