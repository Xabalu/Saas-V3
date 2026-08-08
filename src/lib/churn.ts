/* ============================================================
   Motor de alertas de risco de churn — funções puras, testáveis via node
   ============================================================ */
import type { Client } from "@/lib/db";
import { daysSince, daysUntilRenewal } from "@/lib/date-utils";

export type ChurnLevel = "critica" | "alta" | "media" | "info";

export interface ChurnAlert {
  clientId: string;
  clientName: string;
  level: ChurnLevel;
  key: string;
  title: string;
  detail: string;
}

const LEVEL_ORDER: Record<ChurnLevel, number> = { critica: 0, alta: 1, media: 2, info: 3 };

/** Cliente "de fato" = estágio cliente, ou lifecycle não-churned. */
function isActiveClient(c: Client): boolean {
  return c.stage === "cliente" || c.lifecycleStage === "recurring_customer";
}

/** Última atividade conhecida: updatedAt do cliente ou entrada mais recente do history. */
function lastActivityAt(c: Client): number {
  const hAt = c.history?.[0]?.at;
  return Math.max(c.updatedAt ?? c.createdAt ?? 0, hAt ?? 0);
}

/**
 * Gera os alertas de risco. Nenhuma dependência de estado externo —
 * tudo derivado de `clients`. Retorna lista vazia quando não há risco.
 */
export function computeChurnAlerts(clients: Client[]): ChurnAlert[] {
  const now = Date.now();
  const alerts: ChurnAlert[] = [];

  for (const c of clients) {
    if (!c.id) continue;

    // 1) SLA de upsell estourado (crítica)
    if (c.stage === "upsell" && c.upsellDueAt && c.upsellDueAt < now) {
      alerts.push({
        clientId: c.id,
        clientName: c.name,
        level: "critica",
        key: "upsell_stale",
        title: "SLA de upsell estourado",
        detail: `Oportunidade de upsell expirou em ${new Date(c.upsellDueAt).toLocaleDateString("pt-BR")}.`,
      });
    }

    if (!isActiveClient(c)) continue;

    // 2) Renovação próxima / vencida (alta / crítica)
    const renewal = c.accountData?.renewalDate;
    if (renewal) {
      const days = daysUntilRenewal(renewal, now);
      if (days !== null) {
        if (days < 0) {
          alerts.push({
            clientId: c.id,
            clientName: c.name,
            level: "critica",
            key: "renewal_due",
            title: "Renovação vencida",
            detail: `A renovação de ${renewal} está vencida há ${Math.abs(days)} dia(s).`,
          });
        } else if (days <= 30) {
          alerts.push({
            clientId: c.id,
            clientName: c.name,
            level: "alta",
            key: "renewal_due",
            title: "Renovação em breve",
            detail: `A renovação de ${renewal} vence em ${days} dia(s).`,
          });
        }
      }
    }

    // 3) Sem atividade há mais de 30 dias (média)
    if (daysSince(lastActivityAt(c), now) > 30) {
      alerts.push({
        clientId: c.id,
        clientName: c.name,
        level: "media",
        key: "inactive_30d",
        title: "Cliente sem atividade",
        detail: `Nenhuma movimentação registrada há ${daysSince(lastActivityAt(c), now)} dias.`,
      });
    }

    // 4) Conta sem dados mínimos de operação (info)
    const acc = c.accountData;
    if (!acc?.activeService || !acc?.monthlyInvestment) {
      alerts.push({
        clientId: c.id,
        clientName: c.name,
        level: "info",
        key: "missing_account",
        title: "Ficha técnica incompleta",
        detail: "Serviço ativo e/ou aporte mensal não preenchidos.",
      });
    }

    // 5) Cliente ativo há mais de 30 dias sem NPS (info) — liga com a F9
    const createdAt = c.createdAt ?? 0;
    const hasNps = Boolean(acc?.nps?.score !== undefined);
    if (createdAt && daysSince(createdAt, now) > 30 && !hasNps) {
      alerts.push({
        clientId: c.id,
        clientName: c.name,
        level: "info",
        key: "nps_due",
        title: "NPS pendente",
        detail: "Cliente ativo há mais de 30 dias sem pesquisa de satisfação.",
      });
    }
  }

  return alerts.sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level]);
}

/** Contagem usada no badge do sidebar: críticas + altas. */
export function countCritical(alerts: ChurnAlert[]): number {
  return alerts.filter((a) => a.level === "critica" || a.level === "alta").length;
}
