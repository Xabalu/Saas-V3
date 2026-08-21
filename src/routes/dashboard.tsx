import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState, useMemo, useCallback } from "react";
import { createPortal } from "react-dom";
import { useClients, useNiches, useTemplates, useUpdateClient } from "@/hooks/use-turso";
import type { Client } from "@/lib/db";
import { useDialogs } from "@/components/app-dialogs";
import { brl } from "@/lib/utils/currency";
import { parseMeetingItem, buildCalendarLink, type NormalizedMeeting } from "@/lib/meeting-utils";
import { computeChurnAlerts } from "@/lib/churn";
import { WhatsAppModal } from "@/components/whatsapp-modal";
import { NpsModal } from "@/components/nps-modal";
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
  X,
  Check,
  MessageSquare,
  ShieldAlert,
  CalendarPlus,
  ExternalLink,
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

  const [isClientMounted, setIsClientMounted] = useState(false);
  useEffect(() => {
    setIsClientMounted(true);
  }, []);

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

      {/* ===== OPERAÇÃO EM RISCO (ALERTAS DE CHURN) ===== */}
      <ChurnAlertsPanel clients={clients} />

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
                  data-tip={isClientMounted ? `Atualizado em ${new Date(c.updatedAt).toLocaleString("pt-BR")}` : undefined}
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
                      <span>{isClientMounted ? new Date(c.updatedAt ?? c.createdAt ?? Date.now()).toLocaleDateString("pt-BR") : "—"}</span>
                    </div>
                  </div>
                </div>
              ))}
          </div>


          <Link
            to="/clientes"
            search={{ q: "" }}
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

  const [viewMode, setViewMode] = useState<"kanban" | "month">("kanban");
  const [selectedMeeting, setSelectedMeeting] = useState<NormalizedMeeting | null>(null);
  const [whatsappClient, setWhatsappClient] = useState<Client | null>(null);
  const [whatsappMeeting, setWhatsappMeeting] = useState<NormalizedMeeting | null>(null);
  const [currentDate, setCurrentDate] = useState(() => new Date());
  // Realce do destino durante o arrasto (estado, sem redesenho de tema).
  const [dropTarget, setDropTarget] = useState<string | null>(null);
  // Evita que o "click" fantasma após soltar o card abra o modal por engano.
  const justDraggedRef = useRef(false);

  /** Encontra o objeto Client completo a partir de um meeting (para o WhatsAppModal). */
  const clientOf = useCallback(
    (m: NormalizedMeeting) => clients.find((c) => String(c.id) === m.clientId) ?? null,
    [clients]
  );

  const openWhatsApp = (m: NormalizedMeeting) => {
    setWhatsappClient(clientOf(m));
    setWhatsappMeeting(m);
  };

  const markDropTarget = (key: string) => setDropTarget((cur) => (cur === key ? cur : key));
  const clearDropTarget = () => setDropTarget(null);

  const year = currentDate.getFullYear();
  const month = currentDate.getMonth();

  const monthNames = [
    "Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho",
    "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"
  ];

  const meetings = useMemo(() => {
    const list: NormalizedMeeting[] = [];
    clients.forEach((c) => {
      const clientId = String(c.id);
      const m1 = parseMeetingItem(clientId, c.name, c.company, c.whatsapp || c.accountData?.interlocutorWhatsapp, "reuniao1Date", "Diagnóstico (R1)", c.reuniao1Date);
      if (m1) list.push(m1);

      const m2Raw = c.reuniao2Date || c.accountData?.reuniao2Date;
      const m2 = parseMeetingItem(clientId, c.name, c.company, c.whatsapp || c.accountData?.interlocutorWhatsapp, "reuniao2Date", "Proposta (R2)", m2Raw);
      if (m2) list.push(m2);
    });

    return list.sort((a, b) => a.dateObj.getTime() - b.dateObj.getTime());
  }, [clients]);

  const todayStr = useMemo(() => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  }, []);
  const todayMeetingsCount = useMemo(() => meetings.filter((m) => m.dateKey === todayStr).length, [meetings, todayStr]);
  const upcomingMeetingsCount = useMemo(() => meetings.filter((m) => !m.isPast).length, [meetings]);

  const kanbanColumns = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const tomorrow = new Date(today);
    tomorrow.setDate(today.getDate() + 1);

    const endOfWeek = new Date(today);
    endOfWeek.setDate(today.getDate() + (7 - today.getDay()));
    endOfWeek.setHours(23, 59, 59, 999);

    const todayKey = today.toISOString().split("T")[0];
    const tomorrowKey = tomorrow.toISOString().split("T")[0];

    const colToday = meetings.filter((m) => m.dateKey === todayKey);
    const colTomorrow = meetings.filter((m) => m.dateKey === tomorrowKey);
    const colThisWeek = meetings.filter((m) => m.dateKey !== todayKey && m.dateKey !== tomorrowKey && m.dateObj >= today && m.dateObj <= endOfWeek);
    const colFuture = meetings.filter((m) => m.dateObj > endOfWeek);

    return [
      { id: "today", title: "Hoje", dateKey: todayKey, items: colToday, badgeClass: "bg-emerald-500/20 text-emerald-300 border-emerald-500/30" },
      { id: "tomorrow", title: "Amanhã", dateKey: tomorrowKey, items: colTomorrow, badgeClass: "bg-amber-500/20 text-amber-300 border-amber-500/30" },
      { id: "thisWeek", title: "Esta Semana", items: colThisWeek, badgeClass: "bg-sky-500/20 text-sky-300 border-sky-500/30" },
      { id: "future", title: "Próximos Agendamentos", items: colFuture, badgeClass: "bg-purple-500/20 text-purple-300 border-purple-500/30" },
    ];
  }, [meetings]);

  const calendarDays = useMemo(() => {
    const firstDay = new Date(year, month, 1);
    const startingDay = firstDay.getDay();
    const totalDays = new Date(year, month + 1, 0).getDate();

    const days: Array<{ dateNumber: number; dateKey: string; isCurrentMonth: boolean; isToday: boolean }> = [];
    const prevMonthDays = new Date(year, month, 0).getDate();

    for (let i = startingDay - 1; i >= 0; i--) {
      const d = prevMonthDays - i;
      const prevD = new Date(year, month - 1, d);
      const dateKey = `${prevD.getFullYear()}-${String(prevD.getMonth() + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      days.push({ dateNumber: d, dateKey, isCurrentMonth: false, isToday: dateKey === todayStr });
    }

    for (let d = 1; d <= totalDays; d++) {
      const dateKey = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      days.push({ dateNumber: d, dateKey, isCurrentMonth: true, isToday: dateKey === todayStr });
    }

    const remaining = (7 - (days.length % 7)) % 7;
    for (let d = 1; d <= remaining; d++) {
      const nextD = new Date(year, month + 1, d);
      const dateKey = `${nextD.getFullYear()}-${String(nextD.getMonth() + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      days.push({ dateNumber: d, dateKey, isCurrentMonth: false, isToday: dateKey === todayStr });
    }

    return days;
  }, [year, month, todayStr]);

  const handleDropMeeting = async (e: React.DragEvent, targetDateKey: string) => {
    e.preventDefault();
    e.currentTarget.classList.remove("bg-[color:var(--gold-accent)]/15", "border-[color:var(--gold-accent)]");
    clearDropTarget();

    try {
      const dataStr = e.dataTransfer.getData("application/json");
      if (!dataStr) return;

      const payload: { clientId: string; clientName: string; field: "reuniao1Date" | "reuniao2Date"; typeLabel: string; timeStr: string; rawDate: string } = JSON.parse(dataStr);
      // Normaliza hora para "HH:mm:ss" — o <input type="time"> pode enviar apenas "HH:mm",
      // e o formato "YYYY-MM-DDTHH:mm" não é parseável por new Date() em alguns navegadores.
      const timePart = (payload.timeStr || "10:00").length === 5 ? `${payload.timeStr}:00` : payload.timeStr || "10:00:00";
      const newDateValue = `${targetDateKey}T${timePart}`;

      await updateClientMut.mutateAsync({
        id: payload.clientId,
        patch: { [payload.field]: newDateValue },
        newHistory: [
          {
            at: Date.now(),
            operator: "Operador (Dashboard)",
            action: `Remarcação Kanban (${payload.typeLabel})`,
            from: payload.rawDate as any,
            to: newDateValue as any,
          },
        ],
      });

      const formattedDay = targetDateKey.split("-").reverse().join("/");
      const displayTime = timePart.slice(0, 5);
      notify({
        title: "Reunião Remarcada!",
        description: `${payload.typeLabel} de ${payload.clientName} movida para ${formattedDay} às ${displayTime}.`,
        tone: "success",
      });
    } catch (err: any) {
      notify({ title: "Erro ao remarcar", description: err?.message, tone: "danger" });
    }
  };

  return (
    <section className="panel-sunken animate-rise mb-8 overflow-hidden rounded-xl border border-[color:var(--border-card)] bg-[color:var(--navy-surface)] p-5">
      {/* CABEÇALHO COMPACTO & CONTROLES */}
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-[color:var(--border-card)] pb-3">
        <div className="flex items-center gap-3">
          <div className="grid size-9 place-items-center rounded-lg bg-[color:var(--gold-accent)]/10 text-[color:var(--gold-accent)] border border-[color:var(--gold-accent)]/30">
            <CalendarIcon className="size-4" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <h2 className="font-display text-sm font-bold uppercase tracking-wider md:text-base">Agenda & Kanban de Reuniões</h2>
              {todayMeetingsCount > 0 && (
                <span className="rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] font-bold text-emerald-400 border border-emerald-500/30">
                  {todayMeetingsCount} Hoje
                </span>
              )}
            </div>
            <p className="text-[11px] text-[color:var(--slate-light)]">
              {upcomingMeetingsCount} agendamento(s) ativo(s). Arraste os cards para remarcar ou clique para editar data/hora.
            </p>
          </div>
        </div>

        {/* MODO DE VISÃO E NAVEGAÇÃO */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center rounded-lg bg-[color:var(--navy-deep)]/80 p-0.5 border border-[color:var(--border-card)] text-xs">
            <button
              onClick={() => setViewMode("kanban")}
              className={`rounded px-3 py-1 text-[11px] font-semibold transition ${
                viewMode === "kanban"
                  ? "bg-[color:var(--gold-accent)] text-[#0d0d0f]"
                  : "text-[color:var(--slate-light)] hover:text-[color:var(--text-main)]"
              }`}
            >
              Agenda Semanal
            </button>
            <button
              onClick={() => setViewMode("month")}
              className={`rounded px-3 py-1 text-[11px] font-semibold transition ${
                viewMode === "month"
                  ? "bg-[color:var(--gold-accent)] text-[#0d0d0f]"
                  : "text-[color:var(--slate-light)] hover:text-[color:var(--text-main)]"
              }`}
            >
              Visão Mensal
            </button>
          </div>

          {viewMode === "month" && (
            <div className="flex items-center gap-1 bg-[color:var(--navy-deep)]/80 rounded-lg p-1 border border-[color:var(--border-card)] text-xs">
              <button onClick={() => setCurrentDate(new Date(year, month - 1, 1))} className="p-1 text-[color:var(--slate-light)] hover:text-[color:var(--text-main)]">
                <ChevronLeft className="size-3.5" />
              </button>
              <span className="font-display font-bold px-1.5 min-w-[90px] text-center text-[11px]">
                {monthNames[month]} {year}
              </span>
              <button onClick={() => setCurrentDate(new Date(year, month + 1, 1))} className="p-1 text-[color:var(--slate-light)] hover:text-[color:var(--text-main)]">
                <ChevronRight className="size-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>

      {/* MODO 1: KANBAN / AGENDA SEMANAL COMPACTA */}
      {viewMode === "kanban" && (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {kanbanColumns.map((col) => (
            <div
              key={col.id}
              onDragOver={(e) => {
                e.preventDefault();
                if (col.dateKey) markDropTarget(col.dateKey);
              }}
              onDragLeave={(e) => {
                clearDropTarget();
              }}
              onDrop={(e) => {
                clearDropTarget();
                if (col.dateKey) handleDropMeeting(e, col.dateKey);
              }}
              className={`flex flex-col justify-between rounded-xl border border-[color:var(--border-card)] bg-[color:var(--navy-deep)]/40 p-3 min-h-[160px] max-h-[340px] transition-all ${
                col.dateKey && dropTarget === col.dateKey ? "ring-2 ring-[color:var(--gold-accent)] bg-[color:var(--gold-accent)]/5" : ""
              }`}
            >
              {/* TÍTULO DA COLUNA */}
              <div className="mb-2 flex items-center justify-between border-b border-[color:var(--border-card)] pb-2 shrink-0">
                <span className="font-display text-xs font-bold uppercase tracking-wider text-[color:var(--text-main)]">
                  {col.title}
                </span>
                <span className={`rounded-full px-2 py-0.5 text-[9px] font-bold border ${col.badgeClass}`}>
                  {col.items.length}
                </span>
              </div>

              {/* LISTA DE CARDS */}
              <div className="flex-1 overflow-y-auto space-y-2 pr-1 custom-scrollbar">
                {col.items.length === 0 ? (
                  <div className="py-6 text-center text-[10px] text-[color:var(--slate-light)] italic border border-dashed border-[color:var(--border-card)]/50 rounded-lg">
                    Nenhuma reunião
                  </div>
                ) : (
                  col.items.map((m) => (
                    <div
                      key={`${m.clientId}-${m.field}`}
                      draggable
                      onDragStart={(e) => {
                        justDraggedRef.current = true;
                        e.dataTransfer.setData(
                          "application/json",
                          JSON.stringify({
                            clientId: m.clientId,
                            clientName: m.clientName,
                            field: m.field,
                            typeLabel: m.typeLabel,
                            timeStr: m.timeStr,
                            rawDate: m.rawDate,
                          })
                        );
                      }}
                      onDragEnd={() => {
                        window.setTimeout(() => { justDraggedRef.current = false; }, 60);
                      }}
                      onClick={() => {
                        if (justDraggedRef.current) {
                          justDraggedRef.current = false;
                          return;
                        }
                        setSelectedMeeting(m);
                      }}
                      className={`cursor-grab active:cursor-grabbing group relative rounded-lg border p-2.5 transition-all hover:scale-[1.01] hover:shadow-md ${
                        m.field === "reuniao1Date"
                          ? "bg-amber-500/10 border-amber-500/30 text-amber-200 hover:border-amber-400"
                          : "bg-sky-500/10 border-sky-500/30 text-sky-200 hover:border-sky-400"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-1">
                        <div className="min-w-0">
                          <strong className="block truncate font-display text-xs font-bold text-[color:var(--text-main)] group-hover:text-[color:var(--gold-accent)]">
                            {m.clientName}
                          </strong>
                          <span className="text-[9px] text-[color:var(--slate-light)]">
                            {m.company || "Empresa sem nome"}
                          </span>
                        </div>
                        <GripVertical className="size-3.5 shrink-0 opacity-40 group-hover:opacity-100" />
                      </div>

                      <div className="mt-2 flex items-center justify-between border-t border-[color:var(--border-card)]/40 pt-1.5 text-[10px]">
                        <span className="font-semibold text-[color:var(--gold-accent)]">{m.typeLabel}</span>
                        <span className="inline-flex items-center gap-1 font-mono text-[9px] text-[color:var(--slate-light)]">
                          <Clock className="size-3 text-[color:var(--gold-accent)]" /> {m.formattedDate}
                        </span>
                      </div>
                      <div className="mt-1.5 flex items-center justify-between gap-1">
                        <a
                          href={buildCalendarLink({
                            title: `${m.typeLabel} — ${m.clientName}`,
                            start: m.dateObj,
                            durationMin: 60,
                            details: `Reunião de ${m.typeLabel} com ${m.company ?? m.clientName}.`,
                          })}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="inline-flex items-center gap-1 rounded border border-[color:var(--border-card)] bg-[#0d0d0f]/40 px-1.5 py-0.5 text-[9px] font-bold text-[color:var(--slate-light)] transition-colors hover:text-[color:var(--gold-accent)] hover:border-[color:var(--gold-accent)]/40"
                        >
                          <CalendarPlus className="size-3" /> Calendário
                        </a>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openWhatsApp(m);
                          }}
                          className="inline-flex items-center gap-1 rounded border border-emerald-500/25 bg-emerald-500/5 px-1.5 py-0.5 text-[9px] font-bold text-emerald-400 transition-colors hover:bg-emerald-500/15"
                        >
                          <MessageSquare className="size-3" /> WhatsApp
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* MODO 2: VISÃO MENSAL COMPACTA */}
      {viewMode === "month" && (
        <div className="space-y-1">
          <div className="grid grid-cols-7 gap-1 text-center font-display text-[10px] font-bold uppercase tracking-wider text-[color:var(--slate-light)] mb-1">
            <div>Dom</div><div>Seg</div><div>Ter</div><div>Qua</div><div>Qui</div><div>Sex</div><div>Sáb</div>
          </div>

          <div className="grid grid-cols-7 gap-1 text-xs">
            {calendarDays.map((dayItem) => {
              const dayMeetings = meetings.filter((m) => m.dateKey === dayItem.dateKey);

              return (
                <div
                  key={dayItem.dateKey}
                  onDragOver={(e) => {
                    e.preventDefault();
                    markDropTarget(dayItem.dateKey);
                  }}
                  onDragLeave={(e) => {
                    clearDropTarget();
                  }}
                  onDrop={(e) => {
                    clearDropTarget();
                    handleDropMeeting(e, dayItem.dateKey);
                  }}
                  className={`h-16 rounded-lg border p-1 transition-all flex flex-col justify-between ${
                    dayItem.isToday
                      ? "border-[color:var(--gold-accent)] bg-[color:var(--gold-accent)]/10"
                      : dayItem.isCurrentMonth
                      ? "border-[color:var(--border-card)] bg-[color:var(--navy-deep)]/40 hover:border-[color:var(--border-glass)]"
                      : "border-transparent bg-black/20 opacity-30"
                  } ${dropTarget === dayItem.dateKey ? "ring-2 ring-[color:var(--gold-accent)]" : ""}`}
                >
                  <div className="flex items-center justify-between text-[10px] font-bold">
                    <span className={dayItem.isToday ? "text-[color:var(--gold-accent)]" : "text-[color:var(--slate-light)]"}>
                      {dayItem.dateNumber}
                    </span>
                    {dayMeetings.length > 0 && (
                      <span className="rounded bg-[color:var(--gold-accent)] px-1 py-0.2 text-[9px] font-bold text-[#0d0d0f]">
                        {dayMeetings.length}
                      </span>
                    )}
                  </div>

                  <div className="space-y-0.5 overflow-hidden">
                    {dayMeetings.slice(0, 2).map((m) => (
                      <div
                        key={`${m.clientId}-${m.field}`}
                        draggable
                        onDragStart={(e) => {
                          justDraggedRef.current = true;
                          e.dataTransfer.setData(
                            "application/json",
                            JSON.stringify({
                              clientId: m.clientId,
                              clientName: m.clientName,
                              field: m.field,
                              typeLabel: m.typeLabel,
                              timeStr: m.timeStr,
                              rawDate: m.rawDate,
                            })
                          );
                        }}
                        onDragEnd={() => {
                          window.setTimeout(() => { justDraggedRef.current = false; }, 60);
                        }}
                        onClick={() => {
                          if (justDraggedRef.current) {
                            justDraggedRef.current = false;
                            return;
                          }
                          setSelectedMeeting(m);
                        }}
                        className={`truncate rounded px-1 py-0.5 text-[9px] font-semibold cursor-pointer ${
                          m.field === "reuniao1Date" ? "bg-amber-500/20 text-amber-300" : "bg-sky-500/20 text-sky-300"
                        }`}
                      >
                        {m.clientName} ({m.timeStr})
                      </div>
                    ))}
                    {dayMeetings.length > 2 && (
                      <div className="text-[8px] text-[color:var(--slate-light)] font-bold text-center">
                        +{dayMeetings.length - 2} mais
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* MODAL DE REMARCAÇÃO DIRETA (CLICK-TO-RESCHEDULE) */}
      {selectedMeeting && (
        <RescheduleMeetingModal
          meeting={selectedMeeting}
          onClose={() => setSelectedMeeting(null)}
          onOpenWhatsApp={() => openWhatsApp(selectedMeeting)}
        />
      )}

      {/* MODAL DE WHATSAPP (abre por cima da remarcação, retorna a ela ao fechar) */}
      {(whatsappClient || whatsappMeeting) && (
        <WhatsAppModal
          client={whatsappClient}
          meeting={whatsappMeeting ?? undefined}
          defaultTemplate={whatsappMeeting ? "remarcacao" : "convite_r1"}
          onClose={() => {
            setWhatsappClient(null);
            setWhatsappMeeting(null);
          }}
        />
      )}
    </section>
  );
}

function RescheduleMeetingModal({
  meeting,
  onClose,
  onOpenWhatsApp,
}: {
  meeting: NormalizedMeeting;
  onClose: () => void;
  onOpenWhatsApp: () => void;
}) {
  const updateClientMut = useUpdateClient();
  const { notify } = useDialogs();

  const [dateVal, setDateVal] = useState(meeting.dateKey);
  const [timeVal, setTimeVal] = useState(meeting.timeStr || "10:00");
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Fecha com ESC e trava o scroll do fundo enquanto o modal está aberto
  // (mesmo padrão dos demais modais funcionais do projeto).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener("keydown", onKey, true);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey, true);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  // Sincroniza o formulário quando a reunião muda (evita fechar com data antiga).
  useEffect(() => {
    setDateVal(meeting.dateKey);
    setTimeVal(meeting.timeStr || "10:00");
  }, [meeting.dateKey, meeting.timeStr]);

  // F8 — Registro opcional: marca no histórico que o evento foi criado
  // no calendário (o link é manual; o Google não confirma para nós, então
  // é o operador quem registra). Não altera nenhum dado do cliente.
  const handleRegisterCalendar = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      await updateClientMut.mutateAsync({
        id: meeting.clientId,
        patch: {},
        newHistory: [
          {
            at: Date.now(),
            operator: "Operador (Modal Reschedule)",
            action: `Evento criado no Google Calendar: ${meeting.typeLabel}`,
          },
        ],
      });
      notify({
        title: "Registrado no histórico",
        description: `${meeting.typeLabel} de ${meeting.clientName} marcado como adicionado ao calendário.`,
        tone: "success",
      });
    } catch (err: any) {
      notify({ title: "Erro ao registrar", description: err?.message, tone: "danger" });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!dateVal || !timeVal) return;

    setIsSubmitting(true);
    const timeSec = timeVal.length === 5 ? `${timeVal}:00` : timeVal;
    const newDateTimeStr = `${dateVal}T${timeSec}`;

    try {
      await updateClientMut.mutateAsync({
        id: meeting.clientId,
        patch: { [meeting.field]: newDateTimeStr },
        newHistory: [
          {
            at: Date.now(),
            operator: "Operador (Modal Reschedule)",
            action: `Remarcação de ${meeting.typeLabel}`,
            from: meeting.rawDate as any,
            to: newDateTimeStr as any,
          },
        ],
      });

      const formattedDay = dateVal.split("-").reverse().join("/");
      notify({
        title: "Reunião Remarcada!",
        description: `${meeting.typeLabel} de ${meeting.clientName} alterada para ${formattedDay} às ${timeVal}.`,
        tone: "success",
      });
      onClose();
    } catch (err: any) {
      notify({ title: "Erro ao salvar remarcação", description: err?.message, tone: "danger" });
    } finally {
      setIsSubmitting(false);
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Remarcar ${meeting.typeLabel}`}
      className="fixed inset-0 z-[120] grid min-h-dvh place-items-center overflow-y-auto bg-[color:var(--modal-backdrop)] p-3 backdrop-blur-sm sm:p-4 animate-tab-in"
      onClick={onClose}
    >
      <div className="glass-card animate-scale-in max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-[color:var(--border-card)] px-5 py-4">
          <div className="flex items-center gap-2">
            <CalendarIcon className="size-4 text-[color:var(--gold-accent)]" />
            <h3 className="font-display text-base font-bold uppercase">Remarcar {meeting.typeLabel}</h3>
          </div>
          <button onClick={onClose} className="p-1 text-[color:var(--slate-light)] hover:text-[color:var(--text-main)]" aria-label="Fechar">
            <X className="size-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 px-5 pb-5 pt-4">
          <div className="rounded-lg border border-[color:var(--border-card)] bg-[color:var(--navy-deep)]/80 p-3 text-xs">
            <div className="font-bold text-[color:var(--text-main)]">{meeting.clientName}</div>
            <div className="text-[11px] text-[color:var(--slate-light)]">{meeting.company || "Pessoa Física / Empresa"}</div>
            <div className="mt-2 text-[10px] text-[color:var(--gold-accent)] font-semibold">
              Agendamento atual: {meeting.formattedDate}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="input-label">Nova Data</label>
              <input
                type="date"
                required
                className="input-field"
                value={dateVal}
                onChange={(e) => setDateVal(e.target.value)}
              />
            </div>

            <div>
              <label className="input-label">Horário</label>
              <input
                type="time"
                required
                className="input-field"
                value={timeVal}
                onChange={(e) => setTimeVal(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1">
            <button
              type="button"
              onClick={onOpenWhatsApp}
              disabled={!meeting.whatsapp}
              className="btn-ghost inline-flex items-center justify-center gap-2 text-xs text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/10 disabled:opacity-40 disabled:pointer-events-none"
            >
              <MessageSquare className="size-3.5" /> Avisar no WhatsApp
            </button>
            <a
              href={buildCalendarLink({
                title: `${meeting.typeLabel} — ${meeting.clientName}`,
                start: meeting.dateObj,
                durationMin: 60,
                details: `Reunião de ${meeting.typeLabel} com ${meeting.company ?? meeting.clientName}.`,
              })}
              target="_blank"
              rel="noreferrer"
              className="btn-ghost inline-flex items-center justify-center gap-2 text-xs text-[color:var(--gold-accent)] border border-[color:var(--gold-accent)]/30 hover:bg-[color:var(--gold-accent)]/10"
            >
              <CalendarPlus className="size-3.5" /> Adicionar ao calendário
            </a>
          </div>
          <button
            type="button"
            onClick={() => void handleRegisterCalendar()}
            className="inline-flex w-full items-center justify-center gap-1.5 text-[11px] font-bold text-[color:var(--slate-light)] transition-colors hover:text-[color:var(--gold-accent)]"
          >
            <Check className="size-3" />
            Marcar como adicionado ao calendário (registra no histórico)
          </button>

          <div className="flex items-center justify-end gap-2 border-t border-[color:var(--border-card)] pt-4">
            <button type="button" onClick={onClose} className="btn-ghost text-xs">
              Cancelar
            </button>
            <button type="submit" disabled={isSubmitting} className="btn-gold text-xs font-semibold inline-flex items-center gap-1.5">
              <Check className="size-3.5" /> {isSubmitting ? "Salvando..." : "Confirmar Remarcação"}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}

/* ============================================================
   OPERAÇÃO EM RISCO — alertas de churn do pipeline comercial
   Deriva de src/lib/churn.ts (computeChurnAlerts). Cada linha
   navega para /clientes?q={nome} via useNavigate.
   ============================================================ */
function ChurnAlertsPanel({ clients }: { clients: Client[] }) {
  const navigate = useNavigate();
  const updateClientMut = useUpdateClient();
  const alerts = useMemo(() => computeChurnAlerts(clients), [clients]);
  const [npsTarget, setNpsTarget] = useState<Client | null>(null);

  if (alerts.length === 0) return null;

  const LEVEL_STYLE: Record<string, string> = {
    critica: "border-rose-500/40 bg-rose-500/10 text-rose-400",
    alta: "border-amber-500/40 bg-amber-500/10 text-amber-400",
    media: "border-sky-500/30 bg-sky-500/10 text-sky-400",
    info: "border-[color:var(--border-card)] bg-[color:var(--surface-raised)] text-[color:var(--slate-light)]",
  };
  const LEVEL_BAR: Record<string, string> = {
    critica: "bg-rose-500",
    alta: "bg-amber-500",
    media: "bg-sky-500",
    info: "bg-[color:var(--slate-light)]",
  };
  const LEVEL_LABEL: Record<string, string> = {
    critica: "Crítica",
    alta: "Alta",
    media: "Média",
    info: "Info",
  };
  const critical = alerts.filter((a) => a.level === "critica" || a.level === "alta").length;

  return (
    <section className="panel-sunken animate-rise mb-8 overflow-hidden rounded-xl border border-[color:var(--border-card)] bg-[color:var(--navy-surface)] p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="grid size-9 place-items-center rounded-lg bg-[color:var(--rose-500)]/10 text-rose-400 border border-rose-500/30">
            <ShieldAlert className="size-4" />
          </div>
          <div>
            <h3 className="font-display text-sm font-bold uppercase tracking-widest">Operação em Risco</h3>
            <p className="text-[11px] text-[color:var(--slate-light)]">Atenção automática a contas com risco de churn</p>
          </div>
        </div>
        <span className="rounded-full border border-rose-500/30 bg-rose-500/10 px-3 py-1 text-xs font-bold text-rose-400">
          {critical} de {alerts.length} alerta(s) crítico(s)/alto(s)
        </span>
      </div>

      <div className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
        {alerts.map((a, i) => {
          const client = clients.find((c) => String(c.id) === a.clientId) ?? null;
          const isNpsDue = a.key === "nps_due";
          return (
            <button
              key={`${a.clientId}-${a.key}-${i}`}
              type="button"
              onClick={() => {
                // nps_due abre a pesquisa diretamente; demais navegam para a ficha.
                if (isNpsDue && client) setNpsTarget(client);
                else void navigate({ to: "/clientes", search: { q: a.clientName } });
              }}
              className={`tap text-left rounded-lg border p-3 transition-colors duration-200 hover:brightness-125 ${LEVEL_STYLE[a.level]}`}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-xs font-bold">{a.title}</span>
                <span className="flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                  <span className={`size-1.5 rounded-full ${LEVEL_BAR[a.level]}`} /> {LEVEL_LABEL[a.level]}
                </span>
              </div>
              <div className="mt-1 text-[11px] font-semibold text-[color:var(--text-main)]">{a.clientName}</div>
              <div className="mt-0.5 text-[10px] text-[color:var(--slate-light)]">{a.detail}</div>
            </button>
          );
        })}
      </div>

      {npsTarget && (
        <NpsModal
          client={npsTarget}
          onClose={() => setNpsTarget(null)}
          onSave={async (score, comment) => {
            await updateClientMut.mutateAsync({
              id: String(npsTarget.id),
              patch: {
                accountData: {
                  ...(npsTarget.accountData ?? {}),
                  nps: { score, comment: comment || undefined, at: Date.now() },
                },
              },
              newHistory: [
                {
                  at: Date.now(),
                  operator: "Operador",
                  action: `NPS registrado: ${score}`,
                  delta: { npsScore: score },
                },
              ],
            });
          }}
        />
      )}
    </section>
  );
}
