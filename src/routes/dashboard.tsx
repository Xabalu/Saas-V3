import { createFileRoute } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/db";
import { brl } from "@/lib/utils/currency";
import { TrendingUp, Users, Handshake, Target } from "lucide-react";
import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from "recharts";

export const Route = createFileRoute("/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — SaaS Método V3" },
      { name: "description", content: "Indicadores comerciais em tempo real: faturamento, conversão e reuniões." },
      { property: "og:title", content: "Dashboard Executivo — SaaS Método V3" },
      { property: "og:description", content: "KPIs comerciais e distribuição do pipeline." },
    ],
  }),
  component: DashboardPage,
});

const COLORS = ["#c5a880", "#3b82f6", "#8b5cf6", "#f59e0b", "#f97316", "#10b981", "#64748b", "#ef4444"];

function DashboardPage() {
  const clients = useLiveQuery(() => db.clients.toArray(), []) ?? [];
  const columns = useLiveQuery(() => db.pipelineColumns.orderBy("order").toArray(), []) ?? [];
  const niches = useLiveQuery(() => db.niches.toArray(), []) ?? [];

  const previsto = clients.reduce((s, c) => s + (c.estimatedValue ?? c.proposalValue ?? 0), 0);
  const realizado = clients.filter((c) => c.stage === "cliente").reduce((s, c) => s + (c.closedValue ?? 0), 0);
  const totalLeads = clients.length;
  const ativos = clients.filter((c) => c.stage === "cliente").length;
  const conversao = totalLeads ? (ativos / totalLeads) * 100 : 0;
  const reunioes = clients.filter((c) => ["diagnostico", "proposta"].includes(c.stage)).length;

  const byColumn = columns.map((col) => ({
    name: col.label,
    value: clients.filter((c) => c.stage === col.key).length,
    color: col.color,
  }));

  const byNiche = niches.map((n) => ({
    name: n.name,
    value: clients.filter((c) => c.nicheId === n.id).length,
  })).filter((n) => n.value > 0);

  return (
    <div className="mx-auto max-w-[1400px] p-4 md:p-6">
      <div className="mb-6">
        <h1 className="font-display text-2xl font-bold md:text-3xl">Dashboard Executivo</h1>
        <p className="mt-1 text-sm text-[color:var(--slate-light)]">Visão consolidada do funil comercial em tempo real.</p>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 md:gap-4">
        <Kpi icon={<TrendingUp className="size-5" />} label="Previsto" value={brl(previsto)} tone="gold" />
        <Kpi icon={<Handshake className="size-5" />} label="Realizado" value={brl(realizado)} tone="success" />
        <Kpi icon={<Target className="size-5" />} label="Conversão" value={`${conversao.toFixed(1)}%`} tone="info" />
        <Kpi icon={<Users className="size-5" />} label="Reuniões" value={String(reunioes)} tone="gold" />
      </div>

      <div className="mt-6 grid gap-4 lg:grid-cols-2">
        <div className="glass-card p-4">
          <h3 className="mb-3 font-display text-sm font-semibold uppercase tracking-widest text-[color:var(--slate-light)]">Distribuição por Coluna</h3>
          <div className="h-72">
            <ResponsiveContainer>
              <BarChart data={byColumn}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-card)" />
                <XAxis dataKey="name" tick={{ fill: "var(--slate-light)", fontSize: 10 }} interval={0} angle={-25} textAnchor="end" height={70} />
                <YAxis allowDecimals={false} tick={{ fill: "var(--slate-light)", fontSize: 11 }} />
                <Tooltip contentStyle={{ background: "var(--navy-surface)", border: "1px solid var(--border-card)", borderRadius: 8, color: "var(--text-main)" }} />
                <Bar dataKey="value" radius={[6, 6, 0, 0]}>
                  {byColumn.map((c, i) => <Cell key={i} fill={c.color} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="glass-card p-4">
          <h3 className="mb-3 font-display text-sm font-semibold uppercase tracking-widest text-[color:var(--slate-light)]">Distribuição por Nicho</h3>
          <div className="h-72">
            {byNiche.length === 0 ? (
              <div className="grid h-full place-items-center text-sm text-[color:var(--slate-light)]">Sem clientes cadastrados ainda.</div>
            ) : (
              <ResponsiveContainer>
                <PieChart>
                  <Pie data={byNiche} dataKey="value" nameKey="name" outerRadius={90} label>
                    {byNiche.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
                  </Pie>
                  <Tooltip contentStyle={{ background: "var(--navy-surface)", border: "1px solid var(--border-card)", borderRadius: 8 }} />
                  <Legend wrapperStyle={{ fontSize: 12, color: "var(--slate-light)" }} />
                </PieChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function Kpi({ icon, label, value, tone }: { icon: React.ReactNode; label: string; value: string; tone: "gold" | "success" | "info" }) {
  const color = tone === "gold" ? "var(--gold-accent)" : tone === "success" ? "var(--success)" : "var(--info)";
  return (
    <div className="glass-card p-4">
      <div className="flex items-center justify-between">
        <span className="text-xs uppercase tracking-widest text-[color:var(--slate-light)]">{label}</span>
        <span style={{ color }}>{icon}</span>
      </div>
      <div className="mt-3 font-display text-2xl font-bold">{value}</div>
    </div>
  );
}
