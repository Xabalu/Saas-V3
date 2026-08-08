/* ============================================================
   NPS — funções puras, testáveis via node
   ============================================================ */

export type NpsBucket = "promotor" | "neutro" | "detrator";

export function npsBucket(score: number): NpsBucket {
  if (score >= 9) return "promotor";
  if (score >= 7) return "neutro";
  return "detrator";
}

/**
 * NPS calculado: (promotores − detratores) / total × 100.
 * Retorna 0 quando não há respostas (evita divisão por zero).
 */
export function computeNps(results: number[]): number {
  if (!results.length) return 0;
  const promotores = results.filter((s) => s >= 9).length;
  const detratores = results.filter((s) => s <= 6).length;
  return Math.round(((promotores - detratores) / results.length) * 100);
}

export interface NpsStats {
  nps: number;
  average: number;
  total: number;
  promotores: number;
  neutros: number;
  detratores: number;
}

export function computeNpsStats(results: number[]): NpsStats {
  const total = results.length;
  const promotores = results.filter((s) => s >= 9).length;
  const neutros = results.filter((s) => s >= 7 && s <= 8).length;
  const detratores = results.filter((s) => s <= 6).length;
  return {
    nps: computeNps(results),
    average: total ? results.reduce((s, v) => s + v, 0) / total : 0,
    total,
    promotores,
    neutros,
    detratores,
  };
}
