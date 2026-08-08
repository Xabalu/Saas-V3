/* ============================================================
   Formatação de histórico de movimentações — funções puras
   ============================================================ */
import type { HistoryEntry, StageKey } from "@/lib/db";
import { formatBRDateTime, parseBRDate } from "@/lib/date-utils";

export const STAGE_LABELS: Record<StageKey, string> = {
  lead: "Lead",
  diagnostico: "Diagnóstico",
  proposta: "Proposta",
  proposta_analise: "Proposta em análise",
  contrato_analise: "Contrato em análise",
  cliente: "Cliente",
  upsell: "Upsell",
  proposta_excluida: "Proposta excluída",
  proposta_recusada: "Proposta recusada",
};

function stageLabel(key?: StageKey): string | null {
  if (!key) return null;
  return STAGE_LABELS[key] ?? key;
}

/** Traduz a ação bruta em texto humano para a timeline. */
export function actionLabel(h: HistoryEntry): string {
  switch (h.action) {
    case "move": {
      const from = stageLabel(h.from);
      const to = stageLabel(h.to);
      if (from && to) return `Movido de ${from} para ${to}`;
      if (to) return `Movido para ${to}`;
      return "Movimentação";
    }
    case "remarcacao":
    case "Remarcação Kanban": {
      const deltaMeeting = h.delta?.timeStr ?? h.delta?.formattedDay;
      const target = h.delta?.typeLabel ? String(h.delta.typeLabel) : "reunião";
      return `Reunião remarcada (${target})${deltaMeeting ? ` para ${deltaMeeting}` : ""}`;
    }
    default:
      // Ações livres (criado/ativado/NPS/WhatsApp...) já chegam em texto humano.
      return h.action || "Evento";
  }
}

/** Delta legível para a timeline, ou null quando não há nada para mostrar. */
export function formatHistoryDelta(h: HistoryEntry): string | null {
  if (!h.delta || Object.keys(h.delta).length === 0) return null;
  const d = h.delta;

  const parts: string[] = [];

  if (d.proposalValue !== undefined)
    parts.push(
      `Proposta: R$ ${Number(d.proposalValue).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`,
    );
  if (d.estimatedValue !== undefined)
    parts.push(
      `Estimado: R$ ${Number(d.estimatedValue).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`,
    );
  if (d.closedValue !== undefined)
    parts.push(
      `Fechado: R$ ${Number(d.closedValue).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}`,
    );
  if (d.upsellDueAt) {
    const t = typeof d.upsellDueAt === "number" ? d.upsellDueAt : Date.parse(String(d.upsellDueAt));
    if (!Number.isNaN(t)) parts.push(`SLA de upsell até ${formatBRDateTime(t)}`);
  }
  if (d.reuniao1Date) {
    const t =
      parseBRDate(String(d.reuniao1Date))?.getTime() ?? new Date(String(d.reuniao1Date)).getTime();
    if (!Number.isNaN(t)) parts.push(`R1 em ${formatBRDateTime(t)}`);
  }
  if (d.reuniao2Date) {
    const t =
      parseBRDate(String(d.reuniao2Date))?.getTime() ?? new Date(String(d.reuniao2Date)).getTime();
    if (!Number.isNaN(t)) parts.push(`R2 em ${formatBRDateTime(t)}`);
  }
  if (d.timeStr) parts.push(`Horário ${String(d.timeStr)}`);
  if (d.operator) parts.push(`Operador: ${String(d.operator)}`);

  return parts.length ? parts.join(" · ") : null;
}
