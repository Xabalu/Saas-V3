import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo } from "react";
import {
  BarChart3,
  TrendingUp,
  Wallet,
  Filter,
  Info,
  ArrowUpRight,
  ArrowDownRight,
  Target,
} from "lucide-react";
import { useClients, useMonthlySnapshots, useEnsureMonthlySnapshot } from "@/hooks/use-turso";
import { useSettingsStore } from "@/lib/stores/settings-store";
import { brl } from "@/lib/utils/currency";
import { buildHistorySeries, profitMargin, buildConversionFunnel } from "@/lib/analytics";
import { computeNpsStats } from "@/lib/nps";
import { monthKeyOf } from "@/lib/date-utils";

export const Route = createFileRoute("/relatorios")({
  head: () => ({
    meta: [
      { title: "Relatórios V3 — SaaS Método V3" },
      {
        name: "description",
        content: "KPIs históricos, funil de conversão, rentabilidade por cliente e NPS.",
      },
      { property: "og:title", content: "Relatórios V3" },
      {
        property: "og:description",
        content: "Inteligência comercial: séries mensais, funil, margem e satisfação.",
      },
    ],
  }),
  component: RelatoriosPage,
});

function RelatoriosPage() {
  const { data: clients = [] } = useClients();
  const { data: snapshots = [] } = useMonthlySnapshots();
  const ensureSnapshot = useEnsureMonthlySnapshot();
  const settings = useSettingsStore();

  // Garante (idempotente) o snapshot do mês corrente no primeiro acesso.
  const monthKey = useMemo(() => monthKeyOf(Date.now()), []);
  const mutateEnsure = ensureSnapshot.mutate;
  useEffect(() => {
    if (!settings.loaded) return;
    mutateEnsure(monthKey);
  }, [monthKey, mutateEnsure, settings.loaded]);

  // Série histórica (F4) — snapshots vêm desc (mais recente primeiro).
  const series = useMemo(() => {
    const sorted = [...snapshots].sort((a, b) => a.monthKey.localeCompare(b.monthKey));
    return buildHistorySeries(sorted);
  }, [snapshots]);

  // Funil mensal (F6) — a partir dos movimentos registrados no client_history.
  const allHistory = useMemo(
    () => clients.flatMap((c) => (c.history ?? []).map((h) => ({ ...h, clientId: c.id }))),
    [clients],
  );
  const funnel = useMemo(() => buildConversionFunnel(allHistory), [allHistory]);

  // Rentabilidade (F5) — receita = monthlyInvestment || closedValue; custo = settings.
  const cost = settings.operationalCostPerClient ?? 0;
  const rentabilidade = useMemo(() => {
    return clients
      .filter((c) => c.stage === "cliente")
      .map((c) => {
        const revenue = c.accountData?.monthlyInvestment ?? c.closedValue ?? 0;
        return { client: c, revenue, ...profitMargin(revenue, cost) };
      })
      .filter((r) => r.revenue > 0)
      .sort((a, b) => b.amount - a.amount);
  }, [clients, cost]);

  // NPS (F9) — accountData.nps dos clientes.
  const npsResults = useMemo(() => {
    return clients
      .map((c) => c.accountData?.nps?.score)
      .filter((s): s is number => typeof s === "number");
  }, [clients]);
  const nps = computeNpsStats(npsResults);

  const isBaseline = series.length <= 1;

  return (
    <div className="mx-auto max-w-[1200px] p-4 md:p-6">
      <div className="mb-6 flex flex-wrap items-center gap-3">
        <span className="grid size-10 place-items-center rounded-xl border border-[color:var(--border-card)] bg-[color:var(--surface-raised)] text-[color:var(--gold-accent)]">
          <BarChart3 className="size-5" />
        </span>
        <div>
          <h1 className="font-display text-2xl font-bold md:text-3xl">Relatórios V3</h1>
          <p className="mt-1 text-sm text-[color:var(--slate-light)]">
            Inteligência comercial a partir do que está registrado no sistema.
          </p>
        </div>
      </div>

      {/* Badge de honestidade — série iniciada na implementação (F4) */}
      {isBaseline && (
        <div className="mb-6 flex items-start gap-2 rounded-xl border border-[color:var(--gold-accent)]/30 bg-[color:var(--gold-accent)]/5 p-3 text-xs text-[color:var(--gold-accent)]">
          <Info className="mt-0.5 size-3.5 shrink-0" />
          <p>
            <strong>Histórico inicia na implementação.</strong> O snapshot deste mês é a linha de
            base — meses anteriores não podem ser reconstruídos. A série vai crescer a partir de
            agora.
          </p>
        </div>
      )}

      {/* ── KPIs históricos (F4) ─────────────────────────────── */}
      <section className="glass-card p-5">
        <h2 className="flex items-center gap-2 font-display text-sm uppercase tracking-wide">
          <TrendingUp className="size-4 text-[color:var(--gold-accent)]" /> KPIs Históricos
        </h2>

        {series.length === 0 ? (
          <EmptyState text="Nenhum snapshot ainda. O snapshot do mês é criado automaticamente no primeiro acesso." />
        ) : (
          <>
            <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
              <KpiCard
                label="MRR atual"
                value={brl(series[series.length - 1].mrr)}
                sub={
                  series.length > 1
                    ? `Início do mês: ${brl(series[series.length - 1].mrrAtStart)}`
                    : "Linha de base"
                }
                tone="gold"
              />
              <KpiCard
                label="Variação mensal"
                value={
                  series[series.length - 1].variationPct === null
                    ? "—"
                    : `${series[series.length - 1].variationPct!.toFixed(1)}%`
                }
                sub={
                  series[series.length - 1].variationPct === null
                    ? "Sem mês anterior"
                    : "vs. mês anterior"
                }
                tone={
                  series[series.length - 1].variationPct === null ||
                  series[series.length - 1].variationPct! >= 0
                    ? "success"
                    : "danger"
                }
              />
              <KpiCard
                label="Novos clientes"
                value={String(series.reduce((s, r) => s + r.newClients, 0))}
                sub="total na série"
                tone="neutral"
              />
              <KpiCard
                label="LTV (mês atual)"
                value={brl(computeLtvFromSeries(series))}
                sub="MRR ÷ churn do mês"
                tone="neutral"
              />
            </div>

            {/* Barras mensais de MRR (padrão de divs, sem lib) */}
            <div className="mt-6">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold uppercase tracking-wide text-[color:var(--slate-light)]">
                  Evolução do MRR
                </h3>
                <span className="text-[10px] uppercase tracking-wider text-[color:var(--slate-light)]">
                  mensal
                </span>
              </div>
              <div className="mt-3 flex items-end gap-2 overflow-x-auto pb-2">
                {series.map((row) => {
                  const max = Math.max(...series.map((r) => r.mrr), 1);
                  const h = Math.max(4, Math.round((row.mrr / max) * 140));
                  return (
                    <div
                      key={row.monthKey}
                      className="flex min-w-[52px] flex-1 flex-col items-center gap-1"
                    >
                      <div className="text-[10px] font-semibold text-[color:var(--gold-accent)]">
                        {brl(row.mrr)}
                      </div>
                      <div
                        className="w-full max-w-[44px] rounded-t-md bg-gradient-to-t from-[color:var(--gold-accent)]/30 to-[color:var(--gold-accent)] animate-column-grow"
                        style={{ height: `${h}px` }}
                        title={`${row.monthKey}: ${brl(row.mrr)}`}
                      />
                      <div className="text-[10px] uppercase tracking-wider text-[color:var(--slate-light)]">
                        {row.monthKey.split("-")[1]}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Tabela da série */}
            <div className="mt-6 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="text-[10px] uppercase tracking-wider text-[color:var(--slate-light)]">
                  <tr>
                    <th className="pb-2 pr-3">Mês</th>
                    <th className="pb-2 pr-3">MRR</th>
                    <th className="pb-2 pr-3">Var. %</th>
                    <th className="pb-2 pr-3">Ativos</th>
                    <th className="pb-2 pr-3">Novos</th>
                    <th className="pb-2 pr-3">Churn</th>
                    <th className="pb-2 pr-3">Receita pontual</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[color:var(--border-card)]">
                  {series.map((row) => (
                    <tr key={row.monthKey} className="text-[color:var(--text-main)]">
                      <td className="py-2 pr-3 font-semibold">{row.monthKey}</td>
                      <td className="py-2 pr-3">{brl(row.mrr)}</td>
                      <td className="py-2 pr-3">
                        {row.variationPct === null ? (
                          <span className="text-[color:var(--slate-light)]">—</span>
                        ) : row.variationPct >= 0 ? (
                          <span className="inline-flex items-center gap-0.5 text-[color:var(--success)]">
                            <ArrowUpRight className="size-3" /> {row.variationPct.toFixed(1)}%
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-0.5 text-rose-400">
                            <ArrowDownRight className="size-3" /> {row.variationPct.toFixed(1)}%
                          </span>
                        )}
                      </td>
                      <td className="py-2 pr-3">{row.activeCount}</td>
                      <td className="py-2 pr-3">{row.newClients}</td>
                      <td className="py-2 pr-3">{row.churned}</td>
                      <td className="py-2 pr-3">{brl(row.transactionalRevenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {/* ── Funil de conversão (F6) ──────────────────────────── */}
      <section className="glass-card mt-5 p-5">
        <h2 className="flex items-center gap-2 font-display text-sm uppercase tracking-wide">
          <Filter className="size-4 text-[color:var(--gold-accent)]" /> Funil de Conversão
        </h2>
        <p className="mt-2 text-[11px] text-[color:var(--slate-light)]">
          Funil considera movimentos registrados no sistema. Dados anteriores podem ser parciais.
        </p>

        {funnel.length === 0 ? (
          <EmptyState text="Sem movimentos registrados ainda. As transições de estágio aparecem aqui por mês." />
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-[10px] uppercase tracking-wider text-[color:var(--slate-light)]">
                <tr>
                  <th className="pb-2 pr-3">Mês</th>
                  <th className="pb-2 pr-3">R1</th>
                  <th className="pb-2 pr-3">R1→R2</th>
                  <th className="pb-2 pr-3">Taxa R1→R2</th>
                  <th className="pb-2 pr-3">R2→Cliente</th>
                  <th className="pb-2 pr-3">Taxa R2→Cliente</th>
                  <th className="pb-2 pr-3">Conversão geral</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[color:var(--border-card)]">
                {funnel.map((m) => (
                  <tr key={m.monthKey} className="text-[color:var(--text-main)]">
                    <td className="py-2 pr-3 font-semibold">{m.monthKey}</td>
                    <td className="py-2 pr-3">{m.totalR1}</td>
                    <td className="py-2 pr-3">{m.r1toR2}</td>
                    <td className="py-2 pr-3">{m.taxaR1R2}%</td>
                    <td className="py-2 pr-3">{m.r2toCliente}</td>
                    <td className="py-2 pr-3">{m.taxaR2Cliente}%</td>
                    <td className="py-2 pr-3">{m.conversaoGeral}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* ── Rentabilidade por cliente (F5) ───────────────────── */}
      <section className="glass-card mt-5 p-5">
        <h2 className="flex items-center gap-2 font-display text-sm uppercase tracking-wide">
          <Wallet className="size-4 text-[color:var(--gold-accent)]" /> Rentabilidade por Cliente
        </h2>
        <p className="mt-2 text-[11px] text-[color:var(--slate-light)]">
          Receita = investimento mensal ou valor fechado. Custo estimado:{" "}
          {cost > 0 ? brl(cost) + "/mês por cliente" : "configure em Configurações (custo = 0)"}.
        </p>

        {rentabilidade.length === 0 ? (
          <EmptyState text="Nenhum cliente ativo com receita registrada ainda." />
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-[10px] uppercase tracking-wider text-[color:var(--slate-light)]">
                <tr>
                  <th className="pb-2 pr-3">Cliente</th>
                  <th className="pb-2 pr-3">Receita</th>
                  <th className="pb-2 pr-3">Custo estimado</th>
                  <th className="pb-2 pr-3">Margem</th>
                  <th className="pb-2 pr-3">%</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[color:var(--border-card)]">
                {rentabilidade.map((r) => (
                  <tr key={String(r.client.id)} className="text-[color:var(--text-main)]">
                    <td className="py-2 pr-3 font-semibold">{r.client.name}</td>
                    <td className="py-2 pr-3">{brl(r.revenue)}</td>
                    <td className="py-2 pr-3">{brl(cost)}</td>
                    <td className="py-2 pr-3">{brl(r.amount)}</td>
                    <td className="py-2 pr-3">
                      <span
                        className={r.amount >= 0 ? "text-[color:var(--success)]" : "text-rose-400"}
                      >
                        {r.pct.toFixed(1)}%
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* ── NPS (F9) ─────────────────────────────────────────── */}
      <section className="glass-card mt-5 p-5">
        <h2 className="flex items-center gap-2 font-display text-sm uppercase tracking-wide">
          <Target className="size-4 text-[color:var(--gold-accent)]" /> Pesquisa de Satisfação (NPS)
        </h2>

        {nps.total === 0 ? (
          <EmptyState text="Nenhum NPS registrado ainda. O alerta 'Pesquisa de satisfação' no Dashboard abre a pesquisa." />
        ) : (
          <>
            {nps.total < 5 && (
              <div className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[color:var(--gold-accent)]/30 bg-[color:var(--gold-accent)]/5 px-3 py-1 text-[11px] text-[color:var(--gold-accent)]">
                <Info className="size-3" /> Amostra pequena ({nps.total} resposta
                {nps.total > 1 ? "s" : ""})
              </div>
            )}
            <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
              <KpiCard
                label="NPS"
                value={String(nps.nps)}
                sub={`${nps.total} resposta${nps.total > 1 ? "s" : ""}`}
                tone="gold"
              />
              <KpiCard label="Média" value={nps.average.toFixed(1)} sub="0 a 10" tone="neutral" />
              <KpiCard
                label="Promotores"
                value={String(nps.promotores)}
                sub="9–10"
                tone="success"
              />
              <KpiCard label="Detratores" value={String(nps.detratores)} sub="0–6" tone="danger" />
            </div>
            <div className="mt-4">
              <DistributionBar
                promotores={nps.promotores}
                neutros={nps.neutros}
                detratores={nps.detratores}
                total={nps.total}
              />
            </div>
          </>
        )}
      </section>
    </div>
  );
}

/** LTV simples a partir da série (MRR ÷ churn do mês mais recente). */
function computeLtvFromSeries(series: ReturnType<typeof buildHistorySeries>): number {
  if (series.length === 0) return 0;
  const last = series[series.length - 1];
  const churnRate = last.activeCount > 0 ? (last.churned / last.activeCount) * 100 : 0;
  if (churnRate <= 0) return 0;
  return last.mrr / (churnRate / 100);
}

const TONES: Record<string, string> = {
  gold: "text-[color:var(--gold-accent)]",
  success: "text-[color:var(--success)]",
  danger: "text-rose-400",
  neutral: "text-[color:var(--text-main)]",
};

function KpiCard({
  label,
  value,
  sub,
  tone,
}: {
  label: string;
  value: string;
  sub: string;
  tone: "gold" | "success" | "danger" | "neutral";
}) {
  return (
    <div className="rounded-xl border border-[color:var(--border-card)] bg-[color:var(--surface-raised)] p-3">
      <div className="text-[10px] font-semibold uppercase tracking-wider text-[color:var(--slate-light)]">
        {label}
      </div>
      <div className={`mt-1 font-display text-lg font-bold ${TONES[tone]}`}>{value}</div>
      <div className="mt-0.5 text-[10px] text-[color:var(--slate-light)]">{sub}</div>
    </div>
  );
}

function DistributionBar({
  promotores,
  neutros,
  detratores,
  total,
}: {
  promotores: number;
  neutros: number;
  detratores: number;
  total: number;
}) {
  const p = total > 0 ? (promotores / total) * 100 : 0;
  const n = total > 0 ? (neutros / total) * 100 : 0;
  const d = total > 0 ? (detratores / total) * 100 : 0;
  return (
    <div>
      <div className="flex h-3 w-full overflow-hidden rounded-full bg-[color:var(--surface-raised)]">
        <div
          className="bg-emerald-500/80 transition-all"
          style={{ width: `${p}%` }}
          title={`Promotores ${p.toFixed(0)}%`}
        />
        <div
          className="bg-[color:var(--gold-accent)]/70 transition-all"
          style={{ width: `${n}%` }}
          title={`Neutros ${n.toFixed(0)}%`}
        />
        <div
          className="bg-rose-500/80 transition-all"
          style={{ width: `${d}%` }}
          title={`Detratores ${d.toFixed(0)}%`}
        />
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-[color:var(--slate-light)]">
        <span>Promotores {p.toFixed(0)}%</span>
        <span>Neutros {n.toFixed(0)}%</span>
        <span>Detratores {d.toFixed(0)}%</span>
      </div>
    </div>
  );
}

function EmptyState({ text }: { text: string }) {
  return (
    <div className="mt-4 rounded-xl border border-dashed border-[color:var(--border-card)] p-6 text-center">
      <div className="mx-auto grid size-10 place-items-center rounded-full bg-[color:var(--surface-raised)] text-[color:var(--slate-light)]">
        <Info className="size-4" />
      </div>
      <p className="mt-2 text-xs text-[color:var(--slate-light)]">{text}</p>
    </div>
  );
}
