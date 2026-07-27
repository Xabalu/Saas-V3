import { createFileRoute, Link } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/db";
import { brl } from "@/lib/utils/currency";
import { Users, CheckCircle2, DollarSign, TrendingUp, Sparkles, Plus, ArrowRight, Layers, KanbanSquare, BookOpen, MonitorPlay, FileSpreadsheet, FileText } from "lucide-react";

export const Route = createFileRoute("/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — SaaS Método V3" },
      { name: "description", content: "Visão consolidada do funil comercial: faturamento, conversão e atividades." },
      { property: "og:title", content: "Dashboard Executivo — SaaS Método V3" },
      { property: "og:description", content: "KPIs comerciais e distribuição do pipeline." },
    ],
  }),
  component: DashboardPage,
});

function DashboardPage() {
  const clients = useLiveQuery(() => db.clients.toArray(), []) ?? [];
  const niches = useLiveQuery(() => db.niches.toArray(), []) ?? [];

  const leadsAtivos = clients.filter((c) => c.stage !== "cliente" && c.stage !== "proposta_excluida" && c.stage !== "proposta_recusada").length;
  const ativos = clients.filter((c) => c.stage === "cliente");
  const pipelineEstimado = clients.filter((c) => c.stage !== "cliente").reduce((s, c) => s + (c.proposalValue ?? c.estimatedValue ?? 0), 0);
  const faturamentoMensal = ativos.reduce((s, c) => s + (c.closedValue ?? 0), 0);

  const recent = [...clients].sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 5);
  const nicheName = (id?: number) => niches.find((n) => n.id === id)?.name;

  return (
    <div className="mx-auto max-w-[1400px] p-4 md:p-6">
      {/* Hero card */}
      <div className="glass-card mb-6 flex flex-wrap items-center justify-between gap-6 border-[color:var(--border-glass)] bg-gradient-to-br from-[color:var(--navy-surface)] to-[color:var(--navy-deep)] p-6 md:p-8">
        <div className="min-w-0 flex-1">
          <div className="mb-3 inline-flex items-center gap-1.5 rounded-md border border-[color:var(--border-glass)] bg-[color:var(--gold-accent)]/10 px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-[color:var(--gold-accent)]">
            <Sparkles className="size-3" /> Dashboard Operacional
          </div>
          <h1 className="font-display text-3xl font-bold leading-tight md:text-4xl">Visão Geral Comercial &amp; Executiva</h1>
          <p className="mt-2 max-w-3xl text-sm text-[color:var(--slate-light)] md:text-base">Acompanhe a saúde do funil de vendas, faturamento recorrente, atalhos rápidos para apresentações e emissão de escopos técnicos.</p>
        </div>
        <Link to="/progresso" className="btn-gold inline-flex items-center gap-2">
          <Plus className="size-4" /> Novo Cadastro
        </Link>
      </div>

      {/* KPI grid */}
      <div className="stagger-children mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Kpi icon={<Users className="size-4" />} label="Leads em Negociação" value={String(leadsAtivos)} sub="Cadastros no funil ativo" tone="gold" />
        <Kpi icon={<CheckCircle2 className="size-4" />} label="Clientes Fechados" value={String(ativos.length)} sub="Contratos ativos" tone="success" />
        <Kpi icon={<DollarSign className="size-4" />} label="Pipeline Estimado" value={brl(pipelineEstimado)} sub="Oportunidades em aberto" tone="info" />
        <Kpi icon={<TrendingUp className="size-4" />} label="Faturamento Mensal" value={`${brl(faturamentoMensal)}/mês`} sub="Receita recorrente real" tone="gold" />
      </div>

      {/* Atividades recentes */}
      <div className="glass-card mb-6 p-5 md:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-lg font-bold">Atividades &amp; Negociações Recentes</h2>
            <p className="text-xs text-[color:var(--slate-light)]">Últimos clientes cadastrados ou atualizados no sistema.</p>
          </div>
          <Link to="/progresso" className="inline-flex items-center gap-1.5 text-xs font-semibold text-[color:var(--gold-accent)] hover:underline">
            Abrir Kanban Completo <ArrowRight className="size-3.5" />
          </Link>
        </div>
        <div className="space-y-2">
          {recent.length === 0 && <div className="rounded-md border border-dashed border-[color:var(--border-card)] p-8 text-center text-sm text-[color:var(--slate-light)]">Sem atividades recentes.</div>}
          {recent.map((c) => (
            <div key={c.id} className="flex flex-wrap items-center gap-3 rounded-lg border border-[color:var(--border-card)] bg-[color:var(--navy-deep)] p-3 transition hover:border-[color:var(--border-glass)]">
              <div className="grid size-10 shrink-0 place-items-center rounded-md bg-[color:var(--gold-accent)]/15 font-display text-xs font-bold uppercase text-[color:var(--gold-accent)]">{c.name.slice(0, 2)}</div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <div className="truncate font-semibold">{c.name}</div>
                  <span className="rounded-md border border-[color:var(--gold-accent)]/40 bg-[color:var(--gold-accent)]/10 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[color:var(--gold-accent)]">{c.stage === "cliente" ? "Ativo" : "Lead"}</span>
                </div>
                <div className="truncate text-[11px] text-[color:var(--slate-light)]">
                  {c.company && <>Contato: {c.company}</>}
                  {nicheName(c.nicheId) && <> · Segmento: {nicheName(c.nicheId)}</>}
                </div>
              </div>
              <div className="text-right">
                <div className="text-[10px] uppercase tracking-widest text-[color:var(--slate-light)]">Valor Estimado</div>
                <div className="text-sm font-bold text-[color:var(--gold-accent)]">{brl(c.closedValue ?? c.proposalValue ?? c.estimatedValue ?? 0)}</div>
              </div>
              <div className="flex gap-2">
                <Link to="/clientes" className="btn-ghost text-xs">Ver Ficha</Link>
                <Link to="/escopos" className="inline-flex items-center gap-1 rounded-md border border-[color:var(--success)]/40 bg-[color:var(--success)]/10 px-3 py-1.5 text-xs font-semibold text-[color:var(--success)] hover:bg-[color:var(--success)]/20"><FileSpreadsheet className="size-3" /> Escopo</Link>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Módulos */}
      <div className="mb-6">
        <h2 className="mb-3 inline-flex items-center gap-2 font-display text-lg font-bold"><Layers className="size-4 text-[color:var(--gold-accent)]" /> Navegação por Módulos</h2>
        <div className="stagger-children grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <ModuleCard to="/progresso" icon={<KanbanSquare className="size-5" />} tone="info" title="Progresso do Cliente (CRM)" desc="Kanban comercial com reuniões RN1/RN2." />
          <ModuleCard to="/nichos" icon={<BookOpen className="size-5" />} tone="warning" title="Banco de Nichos" desc="Roteiros e perguntas de qualificação por nicho." />
          <ModuleCard to="/templates" icon={<MonitorPlay className="size-5" />} tone="purple" title="Biblioteca de Templates" desc="Slides das apresentações RN1/RN2." />
          <ModuleCard to="/escopos" icon={<FileText className="size-5" />} tone="success" title="Gerador de Escopos V3" desc="Tabela de planos e mesa de ROI." />
        </div>
      </div>
    </div>
  );
}

function Kpi({ icon, label, value, sub, tone }: { icon: React.ReactNode; label: string; value: string; sub: string; tone: "gold" | "success" | "info" }) {
  const color = tone === "gold" ? "var(--gold-accent)" : tone === "success" ? "var(--success)" : "var(--info)";
  return (
    <div className="glass-card p-5">
      <div className="mb-4 flex items-start justify-between gap-3">
        <span className="text-[10px] font-bold uppercase tracking-widest text-[color:var(--slate-light)]">{label}</span>
        <span className="grid size-8 place-items-center rounded-md" style={{ background: `${color}1F`, color }}>{icon}</span>
      </div>
      <div className="font-display text-3xl font-bold" style={{ color }}>{value}</div>
      <div className="mt-2 flex items-center gap-1.5 text-[11px] text-[color:var(--slate-light)]">
        <span className="inline-block size-1.5 rounded-full" style={{ background: color }} />
        {sub}
      </div>
    </div>
  );
}

function ModuleCard({ to, icon, tone, title, desc }: { to: string; icon: React.ReactNode; tone: "info" | "warning" | "purple" | "success"; title: string; desc: string }) {
  const map = { info: "var(--info)", warning: "var(--warning)", purple: "#a78bfa", success: "var(--success)" } as const;
  const c = map[tone];
  return (
    <Link to={to} className="glass-card group flex h-full flex-col p-5 transition hover:border-[color:var(--border-glass)]">
      <div className="mb-4 flex items-center justify-between">
        <div className="grid size-10 place-items-center rounded-lg" style={{ background: `${c}1F`, color: c }}>{icon}</div>
        <ArrowRight className="size-4 text-[color:var(--slate-light)] transition group-hover:translate-x-1 group-hover:text-[color:var(--gold-accent)]" />
      </div>
      <h3 className="font-display text-sm font-bold">{title}</h3>
      <p className="mt-1 text-xs text-[color:var(--slate-light)]">{desc}</p>
    </Link>
  );
}
