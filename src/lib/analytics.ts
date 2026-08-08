/* ============================================================
   Analytics — funções puras (KPIs históricos, funil, rentabilidade, LTV)
   ============================================================ */
import type { HistoryEntry } from "@/lib/db";
import { monthKeyOf } from "@/lib/date-utils";

// ---------------------------------------------------------------------------
// LTV
// ---------------------------------------------------------------------------

/** Regra declarada: MRR ÷ taxa de churn mensal (em %). 0 quando sem churn. */
export function computeLtv(mrr: number, churnRatePct: number): number {
  if (!Number.isFinite(churnRatePct) || churnRatePct <= 0) return 0;
  return mrr / (churnRatePct / 100);
}

// ---------------------------------------------------------------------------
// Séries históricas (monthly_snapshots)
// ---------------------------------------------------------------------------

export interface SnapshotRow {
  monthKey: string;
  mrr: number;
  activeCount: number;
  totalClients: number;
  newClients: number;
  churned: number;
  transactionalRevenue: number;
}

export interface MonthRow extends SnapshotRow {
  mrrAtStart: number;
  variationPct: number | null;
}

/** Preenche mrrAtStart (mês anterior) e a variação % da série. */
export function buildHistorySeries(rows: SnapshotRow[]): MonthRow[] {
  const sorted = [...rows].sort((a, b) => a.monthKey.localeCompare(b.monthKey));
  return sorted.map((row, i) => {
    const mrrAtStart = i > 0 ? sorted[i - 1].mrr : row.mrr;
    const variationPct =
      i > 0 && mrrAtStart > 0 ? ((row.mrr - mrrAtStart) / mrrAtStart) * 100 : null;
    return { ...row, mrrAtStart, variationPct };
  });
}

// ---------------------------------------------------------------------------
// Rentabilidade
// ---------------------------------------------------------------------------

export function profitMargin(revenue: number, cost: number): { amount: number; pct: number } {
  const amount = revenue - cost;
  const pct = revenue > 0 ? (amount / revenue) * 100 : 0;
  return { amount, pct };
}

// ---------------------------------------------------------------------------
// Funil de conversão ao longo do tempo (a partir de client_history)
// ---------------------------------------------------------------------------

export interface ConversionMonth {
  monthKey: string;
  r1toR2: number;
  r2toCliente: number;
  leadToCliente: number;
  totalR1: number;
  totalR2: number;
  taxaR1R2: number;
  taxaR2Cliente: number;
  conversaoGeral: number;
}

function pct(part: number, whole: number): number {
  return whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0;
}

/**
 * Agrega as transições do `client_history` por mês. Considera apenas os
 * movimentos registrados no sistema (dados históricos podem ser parciais —
 * nota exibida na UI).
 */
export function buildConversionFunnel(history: HistoryEntry[]): ConversionMonth[] {
  const byMonth = new Map<string, ConversionMonth>();

  const ensure = (mk: string): ConversionMonth => {
    let m = byMonth.get(mk);
    if (!m) {
      m = {
        monthKey: mk,
        r1toR2: 0,
        r2toCliente: 0,
        leadToCliente: 0,
        totalR1: 0,
        totalR2: 0,
        taxaR1R2: 0,
        taxaR2Cliente: 0,
        conversaoGeral: 0,
      };
      byMonth.set(mk, m);
    }
    return m;
  };

  for (const h of history) {
    const mk = monthKeyOf(h.at);
    const m = ensure(mk);

    if (h.action === "move") {
      if (h.from === "lead" && h.to === "diagnostico") m.totalR1 += 1;
      if (h.from === "diagnostico" && h.to === "proposta") {
        m.r1toR2 += 1;
        m.totalR2 += 1;
      }
      if (h.from === "proposta" && h.to === "cliente") {
        m.r2toCliente += 1;
        m.leadToCliente += 1;
      }
    }
  }

  const months = [...byMonth.values()].sort((a, b) => a.monthKey.localeCompare(b.monthKey));
  for (const m of months) {
    m.taxaR1R2 = pct(m.r1toR2, m.totalR1);
    m.taxaR2Cliente = pct(m.r2toCliente, m.totalR2);
    m.conversaoGeral = pct(m.leadToCliente, m.totalR1);
  }

  return months;
}
