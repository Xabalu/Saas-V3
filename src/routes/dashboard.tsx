import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState, useMemo, useCallback } from "react";
import { useClients, useNiches, useTemplates, useUpdateClient } from "@/hooks/use-turso";
import { useDialogs } from "@/components/app-dialogs";
import { brl } from "@/lib/utils/currency";
import {
  Plus,
  ArrowRight,
  ArrowUpRight,
  KanbanSquare,
  BookOpen,
  MonitorPlay,
  FileText,
  Bell,
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Clock,
  GripVertical,
} from "lucide-react";

export const Route = createFileRoute("/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — SaaS Método V3" },
      { name: "description", content: "Visão executiva em tempo real: MRR, receita pontual, conversão e atividades do pipeline comercial." },
      { property: "og:title", content: "Dashboard Executivo" },
      { property: "og:description", content: "Métricas comerciais e de faturamento em tempo real." },
    ],
  }),
  component: DashboardPage,
});

/** Conta de 0 até `value` respeitando prefers-reduced-motion. */
function useCountUp(value: number, duration = 900) {
  const safeValue = Number.isFinite(value) ? value : 0;
  const [display, setDisplay] = useState(safeValue);
  const fromRef = useRef(0);

  useEffect(() => {
    const reduced = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const target = Number.isFinite(value) ? value : 0;
    const from = fromRef.current;
    fromRef.current = target;
    if (reduced || from === target) {
      setDisplay(target);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(from + (target - from) * eased);
      if (t < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);

  return display;
}

export function DashboardPage() {
  const { notify } = useDialogs();
  const { data: clients = [], isLoading: loadingClients } = useClients();
  const { data: niches = [], isLoading: loadingNiches } = useNiches();
  const { data: templates = [], isLoading: loadingTemplates } = useTemplates();
  const loading = loadingClients || loadingNiches || loadingTemplates;

  const {
    leadsAtivos,
    ativos,
    pipelineEstimado,
    mrr,
    receitaPontualMes,
    faturamentoMensal,
    upsellFila,
    conversao,
    recent,
  } = useMemo(() => {
    const leadsAtivosList = clients.filter(
      (c) => c.stage !== "cliente" && c.stage !== "proposta_excluida" && c.stage !== "proposta_recusada" && c.stage !== "upsell"
    );
    const ativosList = clients.filter((c) => c.stage === "cliente");
    const pipelineEst = leadsAtivosList.reduce((s, c) => s + (c.proposalValue ?? c.estimatedValue ?? 0), 0);
    const mrrVal = ativosList
      .filter((c) => c.revenueType !== "transactional")
      .reduce((s, c) => s + (c.closedValue ?? 0), 0);

    const monthStart = (() => { const d = new Date(); d.setDate(1); d.setHours(0, 0, 0, 0); return d.getTime(); })();
    const receitaPontual = clients
      .filter((c) => c.revenueType === "transactional" && (c.oneOffAt ?? c.createdAt ?? 0) >= monthStart)
      .reduce((s, c) => s + (c.oneOffValue ?? 0), 0);

    const upsellCount = clients.filter((c) => c.stage === "upsell").length;
    const convRate = clients.length ? (ativosList.length / clients.length) * 100 : 0;
    const recentFeed = [...clients]
      .sort((a, b) => (b.updatedAt ?? b.createdAt ?? 0) - (a.updatedAt ?? a.createdAt ?? 0))
      .slice(0, 5);

    return {
      leadsAtivos: leadsAtivosList.length,
      ativos: ativosList,
      pipelineEstimado: pipelineEst,
      mrr: mrrVal,
      receitaPontualMes: receitaPontual,
      faturamentoMensal: mrrVal,
      upsellFila: upsellCount,
      conversao: convRate,
      recent: recentFeed,
    };
  }, [clients]);

  const nicheName = useCallback((id?: string) => niches.find((n) => n.id === id)?.name, [niches]);


  return (
    <div className="mx-auto max-w-[1500px] p-4 md:p-8">
      {/* ===== Cabeçalho ===== */}
      <header className="animate-rise mb-8 flex flex-wrap items-end justify-between gap-5">
        <div className="min-w-0">
          <h1 className="font-display text-3xl uppercase leading-none md:text-[2.6rem]">Visão Geral</h1>
          <p className="mt-3 flex items-center gap-2 text-sm text-[color:var(--slate-light)]">
            <span className="inline-block size-2 rounded-full bg-[color:var(--success)] animate-live-dot" />
            Monitoramento executivo em tempo real.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Link
            to="/escopos"
            className="tap tip rounded-xl border border-[color:var(--gold-accent)] px-5 py-2.5 text-sm font-semibold text-[color:var(--gold-accent)] hover:bg-[color:var(--gold-accent)] hover:text-[color:var(--bg-app)]"
            data-tip="Gerar um documento A4 de escopo"
          >
            Emitir Escopo
          </Link>
          <Link
            to="/progresso"
            className="btn-gold tap tip inline-flex items-center gap-2 !rounded-xl"
            data-tip="Adicionar um lead ao pipeline"
          >
            <Plus className="size-4" /> Novo Cadastro
          </Link>
          <button
            type="button"
            onClick={() => notify({ title: "Notificações", description: "Não há novas notificações no momento.", tone: "info" })}
            className="tap tip hidden size-11 place-items-center rounded-full border border-[color:var(--border-card)] bg-[color:var(--surface-raised)] text-[color:var(--slate-light)] hover:border-[color:var(--border-glass)] hover:text-[color:var(--gold-accent)] sm:grid"
            data-tip="Sem notificações no momento"
            aria-label="Notificações"
          >
            <Bell className="size-[18px]" />
          </button>
        </div>
      </header>

      {/* ===== KPIs ===== */}
      <div className="stagger-children mb-8 grid grid-cols-1 gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {loading ? (
          <>
            <KpiSkeleton />
            <KpiSkeleton />
            <KpiSkeleton />
            <KpiSkeleton />
          </>
        ) : (
          <>
            <Kpi
              label="Faturamento Mensal"
              value={faturamentoMensal}
              format="brl"
              note="Receita recorrente (MRR)"
              tone="gold"
              tip={`${ativos.length} contrato(s) recorrente(s) somados`}
              extra={receitaPontualMes > 0 ? `+ ${brl(receitaPontualMes)} em serviços pontuais neste mês` : undefined}
            />
            <Kpi label="Leads em Negociação" value={leadsAtivos} note="Cadastros no funil ativo" tone="neutral" tip="Exclui clientes fechados, recusados e excluídos" />
            <Kpi label="Taxa de Conversão" value={conversao} format="pct" note="Leads que viraram cliente" tone="success" tip={`${ativos.length} de ${clients.length} registros`} />
            <Kpi
              label="Pipeline Estimado"
              value={pipelineEstimado}
              format="brl"
              note="Oportunidades em aberto"
              tone="gold"
              tip="Soma dos valores de proposta em negociação"
              extra={upsellFila > 0 ? `${upsellFila} cliente(s) na fila de upsell` : undefined}
            />
          </>
        )}
      </div>

      {/* ===== CALENDÁRIO KANBAN DE REUNIÕES ===== */}
      <DashboardMeetingsCalendar />

      {/* ===== Grade principal ===== */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Atividades */}
        <section className="panel-sunken animate-rise flex flex-col overflow-hidden xl:col-span-4 xl:self-start">
          <div className="flex items-center justify-between border-b border-[color:var(--border-card)] px-6 py-4">
            <h2 className="font-display text-xs uppercase tracking-[0.2em] text-[color:var(--slate-light)]">Atividade Recente</h2>
            <span className="rounded-md bg-[color:var(--gold-accent)] px-2 py-0.5 text-[10px] font-bold text-[color:var(--bg-app)]">LIVE</span>
          </div>

          <div className="flex-1 space-y-6 px-6 py-6">
            {loading &&
              [0, 1, 2, 3].map((i) => (
                <div key={i} className="flex gap-4" aria-hidden="true">
                  <span className="skel mt-1.5 size-2 shrink-0 rounded-full" />
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="skel skel-text" style={{ width: `${80 - i * 12}%` }} />
                    <div className="skel skel-text" style={{ width: "45%" }} />
                  </div>
                </div>
              ))}

            {!loading && recent.length === 0 && (
              <div className="empty-state animate-fade-in">
                <div className="font-display text-sm uppercase text-[color:var(--text-main)]">Nenhum movimento ainda</div>
                <p className="mx-auto max-w-[28ch] text-xs text-[color:var(--slate-light)]">
                  Cadastre o primeiro lead no pipeline e o histórico começa a aparecer aqui.
                </p>
                <Link
                  to="/progresso"
                  className="tap group mt-2 inline-flex items-center gap-1.5 text-xs font-semibold text-[color:var(--gold-accent)] hover:underline"
                >
                  Abrir pipeline <ArrowRight className="icon-slide size-3.5" />
                </Link>
              </div>
            )}

            {!loading &&
              recent.map((c, i) => (
                <div
                  key={c.id}
                  className="tip tip-below -mx-2 flex gap-4 rounded-lg px-2 py-1 transition-colors duration-200 hover:bg-[color:var(--surface-raised)]"
                  data-tip={`Atualizado em ${new Date(c.updatedAt).toLocaleString("pt-BR")}`}
                  tabIndex={0}
                >
                  <span
                    className="mt-1.5 size-2 shrink-0 rounded-full"
                    style={
                      i === 0
                        ? { background: "var(--gold-accent)", boxShadow: "0 0 10px var(--gold-accent)" }
                        : { background: "var(--navy-deep)", border: "1px solid var(--border-card)" }
                    }
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm">
                      <span data-private className={i === 0 ? "" : "text-[color:var(--text-main)]/80"}>{c.name}</span>
                      {c.stage === "cliente" ? " — contrato ativo" : " — em negociação"}
                      {nicheName(c.nicheId) && <span className="text-[color:var(--gold-accent)]"> · {nicheName(c.nicheId)}</span>}
                    </div>
                    <div className="mt-1 flex items-center gap-2 text-[11px] text-[color:var(--slate-light)]">
                      <span className="num-tabular">{brl(c.oneOffValue ?? c.closedValue ?? c.proposalValue ?? c.estimatedValue ?? 0)}</span>
                      <span>·</span>
                      <span>{new Date(c.updatedAt ?? c.createdAt ?? Date.now()).toLocaleDateString("pt-BR")}</span>
                    </div>
                  </div>
                </div>
              ))}
          </div>


          <Link
            to="/clientes"
            className="border-t border-[color:var(--border-card)] p-4 text-center text-[11px] font-bold uppercase tracking-[0.2em] text-[color:var(--slate-light)] transition-colors hover:text-[color:var(--gold-accent)]"
          >
            Ver todo histórico
          </Link>
        </section>

        {/* Módulos */}
        <div className="stagger-children grid grid-cols-1 gap-6 sm:grid-cols-2 xl:col-span-8">
          <ModuleCard
            to="/progresso"
            icon={<KanbanSquare className="size-4" />}
            title="Pipeline Comercial"
            desc="Kanban de 8 estágios com reuniões RN1 e RN2 e trilha de auditoria."
          >
            {loading ? (
              <ChartSkeleton />
            ) : clients.length === 0 ? (
              <div className="empty-state">
                <span className="label-micro">Pipeline vazio</span>
                <span className="text-xs text-[color:var(--slate-light)]">Cadastre o primeiro lead para ver a conversão.</span>
              </div>
            ) : (
              <div className="space-y-3">
                <div
                  className="tip h-1.5 overflow-hidden rounded-full bg-[color:var(--bg-app)]"
                  data-tip={`${ativos.length} fechados de ${clients.length} registros`}
                >
                  <div
                    className="animate-bar-grow chart-bar h-full rounded-full bg-[color:var(--gold-accent)]"
                    style={{ width: `${Math.max(4, Math.min(100, conversao))}%` }}
                  />
                </div>
                <div className="flex justify-between label-micro">
                  <span>{clients.length} registros</span>
                  <span>{conversao.toFixed(1)}% fechados</span>
                </div>
              </div>
            )}
          </ModuleCard>

          <ModuleCard
            to="/nichos"
            icon={<BookOpen className="size-4" />}
            title="Banco de Nichos"
            desc="Roteiros e perguntas de qualificação organizados por segmento."
          >
            {loading ? (
              <ChartSkeleton />
            ) : niches.length === 0 ? (
              <div className="empty-state">
                <span className="label-micro">Nenhum nicho</span>
                <span className="text-xs text-[color:var(--slate-light)]">Cadastre segmentos para montar seus roteiros.</span>
              </div>
            ) : (
              <>
                <div className="flex h-14 items-end gap-1.5">
                  {niches.slice(0, 6).map((n, i) => (
                    <div
                      key={n.id ?? i}
                      className="animate-column-grow chart-col tip flex-1 rounded-t-sm"
                      data-tip={n.name}
                      tabIndex={0}
                      style={{
                        height: `${34 + ((i * 37) % 66)}%`,
                        background: i === 0 ? "var(--gold-accent)" : "var(--navy-deep)",
                        animationDelay: `${i * 60}ms`,
                      }}
                    />
                  ))}
                </div>
                <div className="mt-3 label-micro">{niches.length} nichos mapeados</div>
              </>
            )}
          </ModuleCard>

          <ModuleCard
            to="/templates"
            icon={<MonitorPlay className="size-4" />}
            title="Biblioteca de Templates"
            desc="Slides das apresentações comerciais em modo ao vivo."
          >
            {loading ? (
              <div className="space-y-2">
                <div className="skel h-9 w-24" />
                <div className="skel skel-text w-32" />
              </div>
            ) : templates.length === 0 ? (
              <div className="empty-state">
                <span className="label-micro">Sem apresentações</span>
                <span className="text-xs text-[color:var(--slate-light)]">Crie o primeiro template comercial.</span>
              </div>
            ) : (
              <>
                <div className="num-tabular font-display text-3xl transition-colors duration-200 group-hover:text-[color:var(--gold-accent)]">
                  {templates.length}
                </div>
                <div className="mt-1 label-micro">apresentações prontas</div>
              </>
            )}
          </ModuleCard>

          <ModuleCard
            to="/escopos"
            icon={<FileText className="size-4" />}
            title="Gerador de Escopos V3"
            desc="Planos comerciais, mesa de ROI e documento A4 pronto para PDF."
          >
            {loading ? (
              <div className="space-y-2">
                <div className="skel h-9 w-40" />
                <div className="skel skel-text w-32" />
              </div>
            ) : (
              <>
                <div className="num-tabular font-display text-3xl transition-colors duration-200 group-hover:text-[color:var(--gold-accent)]">
                  {brl(pipelineEstimado)}
                </div>
                <div className="mt-1 label-micro">em propostas circulando</div>
              </>
            )}
          </ModuleCard>
        </div>

      </div>
    </div>
  );
}

function KpiSkeleton() {
  return (
    <div className="glass-card p-6" aria-hidden="true">
      <div className="skel skel-text w-28" />
      <div className="skel mt-3 h-7 w-36" />
      <div className="skel skel-text mt-5 w-24" />
    </div>
  );
}

function ChartSkeleton() {
  return (
    <div className="space-y-3" aria-hidden="true">
      <div className="skel h-14 w-full" />
      <div className="skel skel-text w-1/2" />
    </div>
  );
}

function Kpi({
  label,
  value,
  note,
  tone,
  format,
  tip,
  extra,
}: {
  label: string;
  value: number;
  note: string;
  tone: "gold" | "success" | "neutral";
  format?: "brl" | "pct";
  tip?: string;
  extra?: string;
}) {
  const animated = useCountUp(value);
  const text = format === "brl" ? brl(animated) : format === "pct" ? `${animated.toFixed(1)}%` : Math.round(animated).toLocaleString("pt-BR");
  const accent = tone === "gold" ? "var(--gold-accent)" : tone === "success" ? "var(--success)" : "var(--text-main)";

  return (
    <div
      className="glass-card corner-glow lift-card tip group p-6"
      data-tip={tip}
      tabIndex={0}
      role="group"
      aria-label={`${label}: ${text}. ${note}${extra ? `. ${extra}` : ""}`}
    >
      <div className="label-micro">{label}</div>
      <div className="num-tabular mt-2 font-display text-[1.75rem] leading-none transition-colors duration-200 group-hover:text-[color:var(--gold-accent)]">
        {text}
      </div>
      <div className="mt-4 flex items-center gap-1.5 text-[11px] font-medium" style={{ color: accent }}>
        <ArrowUpRight className="icon-slide size-3.5" />
        <span className="text-[color:var(--slate-light)]">{note}</span>
      </div>
      {extra && (
        <div className="mt-2 inline-flex rounded-md border border-[color:var(--info)]/35 bg-[color:var(--info)]/10 px-2 py-1 text-[10px] font-semibold text-[color:var(--info)]">
          {extra}
        </div>
      )}
    </div>
  );
}


function ModuleCard({
  to,
  icon,
  title,
  desc,
  children,
}: {
  to: string;
  icon: React.ReactNode;
  title: string;
  desc: string;
  children: React.ReactNode;
}) {
  return (
    <Link to={to} className="panel-card lift-card corner-glow group flex flex-col p-7">
      <div className="mb-4 flex items-center justify-between">
        <span className="grid size-9 place-items-center rounded-xl bg-[color:var(--gold-accent)]/10 text-[color:var(--gold-accent)] transition-colors duration-200 group-hover:bg-[color:var(--gold-accent)] group-hover:text-[color:var(--bg-app)]">
          {icon}
        </span>
        <ArrowRight className="size-4 text-[color:var(--slate-light)] transition-transform duration-200 group-hover:translate-x-1 group-hover:text-[color:var(--gold-accent)]" />
      </div>
      <h3 className="font-display text-base uppercase transition-colors duration-200 group-hover:text-[color:var(--gold-accent)]">{title}</h3>
      <p className="mt-2 mb-6 text-sm text-[color:var(--slate-light)]">{desc}</p>
      <div className="mt-auto">{children}</div>
    </Link>
  );
}

function DashboardMeetingsCalendar() {
  const { data: clients = [] } = useClients();
  const updateClientMut = useUpdateClient();
  const { notify } = useDialogs();

  const [currentDate, setCurrentDate] = useState(() => new Date());

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const monthNames = [
    "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
    "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"
  ];

  const handlePrevMonth = () => {
    setCurrentDate(new Date(year, month - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentDate(new Date(year, month + 1, 1));
  };

  const handleToday = () => {
    setCurrentDate(new Date());
  };

  // Mapear reuniões dos clientes
  const meetings = useMemo(() => {
    const list: Array<{
      clientId: string;
      clientName: string;
      company?: string;
      field: "reuniao1Date" | "reuniao2Date";
      typeLabel: "Diagnóstico (R1)" | "Proposta (R2)";
      rawDate: string;
      dateKey: string;
      timeStr?: string;
    }> = [];

    clients.forEach((c) => {
      const clientId = String(c.id);
      if (c.reuniao1Date) {
        const raw = c.reuniao1Date.trim();
        const dateKey = raw.split("T")[0].split(" ")[0];
        const timePart = raw.includes("T") ? raw.split("T")[1]?.slice(0, 5) : raw.includes(" ") ? raw.split(" ")[1]?.slice(0, 5) : undefined;
        list.push({
          clientId,
          clientName: c.name,
          company: c.company,
          field: "reuniao1Date",
          typeLabel: "Diagnóstico (R1)",
          rawDate: raw,
          dateKey,
          timeStr: timePart,
        });
      }

      const r2 = c.reuniao2Date || c.accountData?.reuniao2Date;
      if (r2) {
        const raw = r2.trim();
        const dateKey = raw.split("T")[0].split(" ")[0];
        const timePart = raw.includes("T") ? raw.split("T")[1]?.slice(0, 5) : raw.includes(" ") ? raw.split(" ")[1]?.slice(0, 5) : undefined;
        list.push({
          clientId,
          clientName: c.name,
          company: c.company,
          field: "reuniao2Date",
          typeLabel: "Proposta (R2)",
          rawDate: raw,
          dateKey,
          timeStr: timePart,
        });
      }
    });

    return list;
  }, [clients]);

  // Gerar dias do mês para a grade do calendário
  const calendarDays = useMemo(() => {
    const firstDayOfMonth = new Date(year, month, 1);
    const startingDayOfWeek = firstDayOfMonth.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const todayStr = new Date().toISOString().split("T")[0];

    const days: Array<{
      dateNumber: number;
      dateKey: string;
      isCurrentMonth: boolean;
      isToday: boolean;
    }> = [];

    const prevMonthDays = new Date(year, month, 0).getDate();
    for (let i = startingDayOfWeek - 1; i >= 0; i--) {
      const d = prevMonthDays - i;
      const prevDate = new Date(year, month - 1, d);
      const dateKey = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      days.push({
        dateNumber: d,
        dateKey,
        isCurrentMonth: false,
        isToday: dateKey === todayStr,
      });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      const dateKey = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      days.push({
        dateNumber: d,
        dateKey,
        isCurrentMonth: true,
        isToday: dateKey === todayStr,
      });
    }

    const remaining = (7 - (days.length % 7)) % 7;
    for (let d = 1; d <= remaining; d++) {
      const nextDate = new Date(year, month + 1, d);
      const dateKey = `${nextDate.getFullYear()}-${String(nextDate.getMonth() + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      days.push({
        dateNumber: d,
        dateKey,
        isCurrentMonth: false,
        isToday: dateKey === todayStr,
      });
    }

    return days;
  }, [year, month]);

  const handleDropMeeting = async (e: React.DragEvent, targetDateKey: string) => {
    e.preventDefault();
    e.currentTarget.classList.remove("bg-[color:var(--gold-accent)]/15", "border-[color:var(--gold-accent)]");

    try {
      const dataStr = e.dataTransfer.getData("application/json");
      if (!dataStr) return;

      const payload: {
        clientId: string;
        clientName: string;
        field: "reuniao1Date" | "reuniao2Date";
        typeLabel: string;
        rawDate: string;
      } = JSON.parse(dataStr);

      let timePart = "10:00";
      if (payload.rawDate.includes("T")) {
        timePart = payload.rawDate.split("T")[1];
      } else if (payload.rawDate.includes(" ")) {
        timePart = payload.rawDate.split(" ")[1];
      }

      const newDateValue = `${targetDateKey}T${timePart}`;

      await updateClientMut.mutateAsync({
        id: payload.clientId,
        patch: { [payload.field]: newDateValue },
        newHistory: [
          {
            at: Date.now(),
            operator: "Operador (Dashboard)",
            action: `Remarcação via Kanban: ${payload.typeLabel}`,
            from: payload.rawDate as any,
            to: newDateValue as any,
          },
        ],
      });

      const formattedDay = targetDateKey.split("-").reverse().join("/");
      notify({
        title: "Reunião Remarcada!",
        description: `${payload.typeLabel} de ${payload.clientName} movida para ${formattedDay}.`,
        tone: "success",
      });
    } catch (err: any) {
      notify({ title: "Erro ao remarcar reunião", description: err?.message, tone: "danger" });
    }
  };

  return (
    <section className="panel-sunken animate-rise mb-8 overflow-hidden rounded-xl border border-[color:var(--border-card)] bg-[color:var(--navy-surface)] p-5 md:p-6">
      {/* CABEÇALHO DO CALENDÁRIO */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4 border-b border-[color:var(--border-card)] pb-4">
        <div>
          <div className="flex items-center gap-2">
            <CalendarIcon className="size-5 text-[color:var(--gold-accent)]" />
            <h2 className="font-display text-lg font-bold md:text-xl uppercase">Calendário de Reuniões Marcadas</h2>
          </div>
          <p className="mt-1 text-xs text-[color:var(--slate-light)]">
            Kanban Interativo de Agendamentos (Diagnóstico & Proposta). Arraste e solte o card no dia desejado para remarcar.
          </p>
        </div>

        {/* CONTROLES DE NAVEGAÇÃO */}
        <div className="flex items-center gap-2">
          <button
            onClick={handleToday}
            className="btn-ghost text-xs px-3 py-1.5 border border-[color:var(--border-card)] hover:border-[color:var(--gold-accent)]"
          >
            Hoje
          </button>
          <div className="flex items-center gap-1 bg-[color:var(--navy-deep)]/80 rounded-lg p-1 border border-[color:var(--border-card)]">
            <button
              onClick={handlePrevMonth}
              className="p-1 rounded hover:bg-[color:var(--surface-raised)] text-[color:var(--slate-light)] hover:text-[color:var(--text-main)]"
              title="Mês anterior"
            >
              <ChevronLeft className="size-4" />
            </button>
            <span className="font-display text-xs font-bold px-2 min-w-[110px] text-center">
              {monthNames[month]} {year}
            </span>
            <button
              onClick={handleNextMonth}
              className="p-1 rounded hover:bg-[color:var(--surface-raised)] text-[color:var(--slate-light)] hover:text-[color:var(--text-main)]"
              title="Próximo mês"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>
        </div>
      </div>

      {/* GRADE DE CABEÇALHO DOS DIAS DA SEMANA */}
      <div className="grid grid-cols-7 gap-1 text-center font-display text-[10px] font-bold uppercase tracking-wider text-[color:var(--slate-light)] mb-2">
        <div>Dom</div>
        <div>Seg</div>
        <div>Ter</div>
        <div>Qua</div>
        <div>Qui</div>
        <div>Sex</div>
        <div>Sáb</div>
      </div>

      {/* GRADE MENSAL DE DIAS DO CALENDÁRIO */}
      <div className="grid grid-cols-7 gap-1.5 text-xs">
        {calendarDays.map((dayItem) => {
          const dayMeetings = meetings.filter((m) => m.dateKey === dayItem.dateKey);

          return (
            <div
              key={dayItem.dateKey}
              onDragOver={(e) => {
                e.preventDefault();
                e.currentTarget.classList.add("bg-[color:var(--gold-accent)]/15", "border-[color:var(--gold-accent)]");
              }}
              onDragLeave={(e) => {
                e.currentTarget.classList.remove("bg-[color:var(--gold-accent)]/15", "border-[color:var(--gold-accent)]");
              }}
              onDrop={(e) => handleDropMeeting(e, dayItem.dateKey)}
              className={`min-h-[90px] rounded-lg border p-1.5 transition-all flex flex-col justify-between ${
                dayItem.isToday
                  ? "border-[color:var(--gold-accent)] bg-[color:var(--gold-accent)]/5"
                  : dayItem.isCurrentMonth
                  ? "border-[color:var(--border-card)] bg-[color:var(--navy-deep)]/40 hover:border-[color:var(--border-glass)]"
                  : "border-transparent bg-black/20 opacity-40"
              }`}
            >
              <div className="flex items-center justify-between text-[10px] font-bold mb-1">
                <span className={dayItem.isToday ? "text-[color:var(--gold-accent)]" : "text-[color:var(--slate-light)]"}>
                  {dayItem.dateNumber}
                </span>
                {dayMeetings.length > 0 && (
                  <span className="rounded bg-[color:var(--gold-accent)]/20 px-1 py-0.2 text-[9px] text-[color:var(--gold-accent)]">
                    {dayMeetings.length}
                  </span>
                )}
              </div>

              {/* LISTA DE REUNIÕES NO DIA */}
              <div className="space-y-1 overflow-y-auto max-h-[100px] custom-scrollbar">
                {dayMeetings.map((m) => (
                  <div
                    key={`${m.clientId}-${m.field}`}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData(
                        "application/json",
                        JSON.stringify({
                          clientId: m.clientId,
                          clientName: m.clientName,
                          field: m.field,
                          typeLabel: m.typeLabel,
                          rawDate: m.rawDate,
                        })
                      );
                    }}
                    className={`cursor-grab active:cursor-grabbing rounded p-1.5 text-[10px] border transition-all hover:scale-[1.02] ${
                      m.field === "reuniao1Date"
                        ? "bg-amber-500/15 border-amber-500/30 text-amber-300"
                        : "bg-sky-500/15 border-sky-500/30 text-sky-300"
                    }`}
                    title="Clique e arraste para outro dia para remarcar"
                  >
                    <div className="flex items-center justify-between gap-1 font-bold">
                      <span className="truncate">{m.clientName}</span>
                      <GripVertical className="size-3 shrink-0 opacity-50" />
                    </div>
                    <div className="mt-0.5 flex items-center justify-between text-[9px] opacity-80">
                      <span>{m.typeLabel}</span>
                      {m.timeStr && (
                        <span className="inline-flex items-center gap-0.5 font-mono">
                          <Clock className="size-2.5" /> {m.timeStr}
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
