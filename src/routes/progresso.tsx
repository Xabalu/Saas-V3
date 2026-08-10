import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { createPortal } from "react-dom";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  useDroppable,
} from "@dnd-kit/core";
import { useSortable, SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ChevronLeft, ChevronRight, ChevronUp, ChevronDown, Play, FileSpreadsheet, Trash2, Plus, Settings, X, MessageCircle, Repeat, Zap, ArrowUpRight, CheckCircle2, Clock, MoveRight, Users, Edit3, Calendar, ClipboardList } from "lucide-react";

import { DEFAULT_COLUMNS, type Client, type StageKey, type RevenueType, type PipelineColumn } from "@/lib/db";
import {
  useClients,
  useNiches,
  usePipelineColumns,
  useTemplates,
  usePlanosComerciais,
  useCreateClient,
  useUpdateClient,
  useDeleteClient,
  useUpsertPipelineColumns,
} from "@/hooks/use-turso";
import { useDialogs } from "@/components/app-dialogs";
import { ClientTimeline } from "@/components/client-timeline";
import { buildCalendarLink } from "@/lib/meeting-utils";
import { useOperatorStore } from "@/lib/stores/operator-store";
import { brl } from "@/lib/utils/currency";
import { maskCpfCnpj, maskWhatsapp } from "@/lib/utils/mask";

export const Route = createFileRoute("/progresso")({
  head: () => ({
    meta: [
      { title: "Leads V3 — Funil Comercial — SaaS Método V3" },
      { name: "description", content: "Pipeline Kanban com 8 estágios, arraste e ações rápidas." },
      { property: "og:title", content: "Leads V3 — Funil Comercial" },
      { property: "og:description", content: "Pipeline Kanban comercial de Leads V3." },
    ],
  }),
  component: ProgressoPage,
});

/** SLA padrão (em dias) para trabalhar o upsell de um cliente transacional. */
const UPSELL_SLA_DAYS = 7;

type DeltaRequirement = { field: keyof Client; label: string; type: "text" | "number" | "cpf-cnpj" | "textarea" | "niche" | "datetime-local" }[];

const REQUIREMENTS: Partial<Record<StageKey, DeltaRequirement>> = {
  diagnostico: [
    { field: "reuniao1Date", label: "Data e Horário da Reunião 1 (Diagnóstico)", type: "datetime-local" },
    { field: "nicheId", label: "Nicho de Atuação", type: "niche" },
    { field: "estimatedValue", label: "Valor Estimado (R$)", type: "number" },
    { field: "responsible", label: "Responsável", type: "text" },
  ],
  proposta: [
    { field: "reuniao2Date", label: "Data e Horário da Reunião 2 (Proposta)", type: "datetime-local" },
    { field: "nicheId", label: "Nicho de Atuação", type: "niche" },
    { field: "proposalValue", label: "Valor da Proposta (R$)", type: "number" },
  ],
  cliente: [
    { field: "cpfCnpj", label: "CNPJ / CPF", type: "cpf-cnpj" },
    { field: "closedValue", label: "Valor Real Fechado (R$)", type: "number" },
  ],
  proposta_excluida: [{ field: "reason", label: "Justificativa", type: "textarea" }],
  proposta_recusada: [{ field: "reason", label: "Justificativa", type: "textarea" }],
};

function isFieldEmpty(client: Client, field: keyof Client): boolean {
  if (field === "proposalValue") {
    const val = client.proposalValue ?? client.estimatedValue;
    return val === undefined || val === null || Number.isNaN(val) || Number(val) <= 0;
  }
  if (field === "reuniao2Date") {
    const val = client.reuniao2Date ?? client.accountData?.reuniao2Date;
    return !val || !String(val).trim();
  }
  const v = client[field];
  if (typeof v === "number") {
    return v === undefined || v === null || Number.isNaN(v) || v <= 0;
  }
  return v === undefined || v === null || String(v).trim() === "";
}

function ProgressoPage() {
  const { data: columns = [] } = usePipelineColumns();
  const { data: clients = [] } = useClients();
  const { data: niches = [] } = useNiches();
  const { data: templates = [] } = useTemplates();
  const createClientMut = useCreateClient();
  const updateClientMut = useUpdateClient();
  const deleteClientMut = useDeleteClient();
  const operator = useOperatorStore((s) => s.operator);
  const navigate = useNavigate();
  const { confirm, notify } = useDialogs();

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [pendingMove, setPendingMove] = useState<{ client: Client; toStage: StageKey } | null>(null);
  const [showNew, setShowNew] = useState<"lead" | "cliente" | null>(null);
  const [showColumns, setShowColumns] = useState(false);
  const [overStage, setOverStage] = useState<string | null>(null);
  const [landedId, setLandedId] = useState<string | null>(null);
  const [upsellTarget, setUpsellTarget] = useState<Client | null>(null);
  const landedTimerRef = useRef<number | null>(null);

  const [viewingClient, setViewingClient] = useState<Client | null>(null);

  useEffect(() => {
    return () => {
      if (landedTimerRef.current !== null) {
        window.clearTimeout(landedTimerRef.current);
      }
    };
  }, []);

  const grouped = useMemo(() => {
    const map = new Map<string, Client[]>();
    for (const col of columns) map.set(col.key, []);
    const sorted = [...clients].sort((a, b) => a.order - b.order);
    for (const c of sorted) {
      if (map.has(c.stage)) map.get(c.stage)!.push(c);
    }
    return map;
  }, [columns, clients]);

  const activeClient = clients.find((c) => c.id === activeId) ?? null;

  const missingRequired = (client: Client, toStage: StageKey | (string & {})) => {
    const reqs = REQUIREMENTS[toStage as StageKey];
    if (!reqs) return false;
    return reqs.some((r) => isFieldEmpty(client, r.field));
  };

  const performMove = async (client: Client, toStage: StageKey | (string & {}), delta?: Record<string, string | number | boolean | null>) => {
    const patch: Partial<Client> = {
      stage: toStage as StageKey,
      updatedAt: Date.now(),
      ...(toStage === "proposta"
        ? {
            proposalValue: delta?.proposalValue ? Number(delta.proposalValue) : client.proposalValue || client.estimatedValue || 0,
            nicheId: delta?.nicheId ? String(delta.nicheId) : client.nicheId || (niches[0]?.id ? String(niches[0].id) : undefined),
            reuniao2Date: delta?.reuniao2Date ? String(delta.reuniao2Date) : client.reuniao2Date || client.accountData?.reuniao2Date,
          }
        : {}),
      ...(toStage === "diagnostico"
        ? {
            reuniao1Date: delta?.reuniao1Date ? String(delta.reuniao1Date) : client.reuniao1Date,
          }
        : {}),
      ...(delta ?? {}),
    };

    if (patch.reuniao2Date) {
      patch.accountData = {
        ...(client.accountData ?? {}),
        reuniao2Date: patch.reuniao2Date,
      };
    }

    const newEntry = { at: Date.now(), operator, action: "move", from: client.stage, to: toStage as StageKey, delta };
    try {
      await updateClientMut.mutateAsync({ id: String(client.id!), patch, newHistory: [newEntry] });
      setLandedId(client.id!);
      if (landedTimerRef.current !== null) window.clearTimeout(landedTimerRef.current);
      landedTimerRef.current = window.setTimeout(() => setLandedId((cur) => (cur === client.id! ? null : cur)), 900);
    } catch (err: any) {
      notify({ title: "Erro ao movimentar card", description: err?.message ?? "Falha no banco de dados.", tone: "danger" });
    }
  };

  const onDragStart = (e: DragStartEvent) => {
    setActiveId(String(e.active.id));
    setOverStage(null);
  };

  const onDragOver = (e: DragOverEvent) => {
    const overId = e.over ? String(e.over.id) : "";
    setOverStage(overId.startsWith("col:") ? overId.slice(4) : null);
  };

  const onDragCancel = () => {
    setActiveId(null);
    setOverStage(null);
  };

  const onDragEnd = async (e: DragEndEvent) => {
    setActiveId(null);
    setOverStage(null);
    const { active, over } = e;
    if (!over) return;
    const overId = String(over.id);
    if (!overId.startsWith("col:")) return;
    const toStage = overId.slice(4) as StageKey;
    const client = clients.find((c) => c.id === String(active.id));
    if (!client || client.stage === toStage) return;
    if (missingRequired(client, toStage)) {
      setPendingMove({ client, toStage });
      return;
    }
    await performMove(client, toStage);
  };

  const deleteClient = async (id: string) => {
    const target = clients.find((c) => c.id === id);
    const ok = await confirm({
      title: "Excluir este cadastro?",
      description: target
        ? `“${target.name}” e todo o histórico de movimentações serão removidos do funil. Esta ação não pode ser desfeita.`
        : "O cadastro e todo o histórico serão removidos do funil.",
      confirmLabel: "Excluir cadastro",
      tone: "danger",
    });
    if (!ok) return;
    try {
      await deleteClientMut.mutateAsync(String(id));
      notify({ title: "Cadastro excluído", description: target?.name, tone: "success" });
    } catch (err: any) {
      notify({ title: "Erro ao excluir cadastro", description: err?.message ?? "Falha no banco de dados.", tone: "danger" });
    }
  };

  const finishOneOff = async (client: Client) => {
    const ok = await confirm({
      title: "Concluir entrega do serviço pontual?",
      description: `“${client.name}” entra na Fila de Upsell com SLA de 7 dias para a oferta de Gestão de Tráfego.`,
      confirmLabel: "Concluir e abrir upsell",
      tone: "gold",
    });
    if (!ok) return;
    const due = Date.now() + UPSELL_SLA_DAYS * 86400000;
    try {
      await performMove(client, "upsell", { upsellDueAt: due, lifecycleStage: "transactional_customer", revenueType: "transactional" });
      notify({ title: "Oportunidade de upsell criada", description: `SLA até ${new Date(due).toLocaleDateString("pt-BR")}`, tone: "gold" });
    } catch (err: any) {
      notify({ title: "Erro ao concluir serviço", description: err?.message ?? "Falha no banco de dados.", tone: "danger" });
    }
  };

  return (
    <div className="mx-auto max-w-[1600px] p-4 md:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold md:text-3xl">Funil Comercial</h1>
          <p className="mt-1 text-sm text-[color:var(--slate-light)]">Arraste os cards entre as colunas para movimentar o pipeline.</p>
        </div>
        <div className="flex items-center gap-2">
          <NewDropdown onPick={setShowNew} />
          <Link to="/classificacao" className="btn-ghost inline-flex items-center gap-2">
            <ClipboardList className="size-4" /> Nova Classificação
          </Link>
          <button className="btn-ghost inline-flex items-center gap-2" onClick={() => setShowColumns(true)}>
            <Settings className="size-4" /> Colunas
          </button>
        </div>
      </div>

      <DndContext sensors={sensors} onDragStart={onDragStart} onDragOver={onDragOver} onDragCancel={onDragCancel} onDragEnd={onDragEnd}>
        <div className="relative">
          <EdgeScroller direction="left" scrollRef={scrollRef} />
          <EdgeScroller direction="right" scrollRef={scrollRef} />
          <div ref={scrollRef} className="kanban-scroll flex gap-3 pb-3">
            {columns.map((col) => (
              <Column
                key={col.key}
                stage={col.key}
                label={col.label}
                color={col.color}
                items={grouped.get(col.key) ?? []}
                isOver={overStage === col.key}
                draggingFrom={activeClient?.stage ?? null}
                landedId={landedId}
                onDelete={deleteClient}
                onFinishOneOff={finishOneOff}
                onConvertUpsell={(c) => setUpsellTarget(c)}
                onPresent={(c) => {
                  const nicheId = c.nicheId ?? niches[0]?.id;
                  const targetType = col.key === "proposta" ? "RN2" : "RN1";
                  const tpl = templates.find((t) => t.type === targetType);
                  if (!tpl) {
                    void confirm({
                      title: "Nenhum template cadastrado",
                      description: "Crie um template de reunião na Biblioteca de Templates antes de apresentar.",
                      acknowledgeOnly: true,
                      tone: "info",
                    });
                    return;
                  }
                  navigate({ to: "/apresentacao/$id", params: { id: String(tpl.id) }, search: { clientId: c.id!, nicheId: nicheId ?? undefined } });
                }}
                onScope={(c) => navigate({ to: "/escopos", search: { clientId: c.id! } })}
                showPresent={col.key === "diagnostico" || col.key === "proposta"}
                onClickCard={(c) => setViewingClient(c)}
              />
            ))}
          </div>
        </div>
        <DragOverlay dropAnimation={{ duration: 220, easing: "cubic-bezier(0.22, 1, 0.36, 1)" }}>
          {activeClient && <ClientCard client={activeClient} dragging />}
        </DragOverlay>
      </DndContext>

      {viewingClient && (
        <LeadDetailsModal
          client={viewingClient}
          niches={niches}
          onClose={() => setViewingClient(null)}
          onScope={(c) => navigate({ to: "/escopos", search: { clientId: c.id! } })}
          onDelete={deleteClient}
        />
      )}

      {pendingMove && (
        <StageDeltaModal
          client={pendingMove.client}
          toStage={pendingMove.toStage}
          niches={niches}
          onCancel={() => setPendingMove(null)}
          onSubmit={async (delta) => {
            await performMove(pendingMove.client, pendingMove.toStage, delta);
            setPendingMove(null);
          }}
        />
      )}

      {upsellTarget && (
        <UpsellConvertModal
          client={upsellTarget}
          onClose={() => setUpsellTarget(null)}
          onConfirm={async (mrr) => {
            await performMove(upsellTarget, "cliente", {
              revenueType: "recurring",
              lifecycleStage: "recurring_customer",
              closedValue: mrr,
              upsellDueAt: null,
            });
            setUpsellTarget(null);
            notify({ title: "Upsell convertido em MRR", description: `${upsellTarget.name} · ${brl(mrr)}/mês`, tone: "success" });
          }}
        />
      )}

      {showNew && <NewRecordModal kind={showNew} onClose={() => setShowNew(null)} />}
      {showColumns && <ManageColumnsModal onClose={() => setShowColumns(false)} />}
    </div>
  );
}

function NewDropdown({ onPick }: { onPick: (k: "lead" | "cliente") => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  return (
    <div className="relative" ref={ref}>
      <button className="btn-gold inline-flex items-center gap-2" onClick={() => setOpen((v) => !v)}>
        <Plus className="size-4" /> Novo Cadastro
      </button>
      {open && (
        <div className="absolute right-0 z-30 mt-2 w-56 overflow-hidden rounded-md border border-[color:var(--border-card)] bg-[color:var(--navy-surface)] shadow-xl">
          <button className="w-full px-4 py-2.5 text-left text-sm hover:bg-[color:var(--navy-deep)]" onClick={() => { onPick("lead"); setOpen(false); }}>Cadastrar Novo Lead</button>
          <button className="w-full px-4 py-2.5 text-left text-sm hover:bg-[color:var(--navy-deep)]" onClick={() => { onPick("cliente"); setOpen(false); }}>Cadastrar Novo Cliente</button>
        </div>
      )}
    </div>
  );
}

function EdgeScroller({ direction, scrollRef }: { direction: "left" | "right"; scrollRef: React.RefObject<HTMLDivElement | null> }) {
  const [canScroll, setCanScroll] = useState(false);
  const rafRef = useRef<number | null>(null);
  const speedRef = useRef(0);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const check = () => {
      const overflow = el.scrollWidth - el.clientWidth;
      if (overflow <= 4) return setCanScroll(false);
      setCanScroll(direction === "left" ? el.scrollLeft > 4 : el.scrollLeft < overflow - 4);
    };
    check();
    el.addEventListener("scroll", check, { passive: true });
    const ro = new ResizeObserver(check);
    ro.observe(el);
    const mo = new MutationObserver(check);
    mo.observe(el, { childList: true, subtree: true });
    return () => { el.removeEventListener("scroll", check); ro.disconnect(); mo.disconnect(); };
  }, [scrollRef, direction]);

  const stop = () => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
    rafRef.current = null;
    speedRef.current = 0;
  };
  useEffect(() => stop, []);

  const start = () => {
    if (rafRef.current !== null) return;
    const step = () => {
      const el = scrollRef.current;
      if (!el) return stop();
      // Aceleração suave: começa lento e atinge a velocidade máxima em ~300ms.
      speedRef.current = Math.min(18, speedRef.current + 1.2);
      el.scrollLeft += direction === "left" ? -speedRef.current : speedRef.current;
      rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
  };

  const page = () => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollBy({ left: (direction === "left" ? -1 : 1) * Math.round(el.clientWidth * 0.8), behavior: "smooth" });
  };

  const Icon = direction === "left" ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      data-active={canScroll}
      aria-hidden={!canScroll}
      tabIndex={canScroll ? 0 : -1}
      className={`kb-edge kb-edge--${direction}`}
      style={{ pointerEvents: canScroll ? "auto" : "none" }}
      onMouseEnter={start}
      onMouseLeave={stop}
      onBlur={stop}
      onClick={() => { stop(); page(); }}
      aria-label={direction === "left" ? "Rolar funil para a esquerda" : "Rolar funil para a direita"}
    >
      <span className="kb-edge__btn">
        <Icon className="size-5" />
      </span>
    </button>
  );
}

type ColumnProps = {
  stage: StageKey | (string & {});
  label: string;
  color: string;
  items: Client[];
  isOver: boolean;
  draggingFrom: string | null;
  landedId: string | null;
  onDelete: (id: string) => void;
  onPresent: (c: Client) => void;
  onScope: (c: Client) => void;
  onFinishOneOff: (c: Client) => void;
  onConvertUpsell: (c: Client) => void;
  showPresent: boolean;
  onClickCard?: (c: Client) => void;
};

function Column({ stage, label, color, items, isOver, draggingFrom, landedId, onDelete, onPresent, onScope, onFinishOneOff, onConvertUpsell, showPresent, onClickCard }: ColumnProps) {
  const { setNodeRef } = useDroppable({ id: `col:${stage}` });
  const total = items.reduce((s, c) => s + (c.closedValue ?? c.proposalValue ?? c.estimatedValue ?? 0), 0);
  const landedHere = landedId != null && items.some((c) => c.id === landedId);
  const willReceive = isOver && draggingFrom !== null && draggingFrom !== stage;
  return (
    <div
      ref={setNodeRef}
      data-over={isOver ? "true" : "false"}
      data-dropping={landedHere ? "true" : "false"}
      className="kb-column flex w-[280px] shrink-0 flex-col rounded-xl border border-[color:var(--border-card)] bg-[color:var(--navy-surface)]"
    >
      <div className="flex items-center justify-between border-b border-[color:var(--border-card)] px-3 py-2.5">
        <div className="flex items-center gap-2 min-w-0">
          <span className="size-2 shrink-0 rounded-full" style={{ background: color }} />
          <span className="truncate font-display text-xs font-semibold uppercase tracking-widest" title={label}>{label}</span>
        </div>
        <span className="rounded-full bg-[color:var(--navy-deep)] px-2 py-0.5 text-[10px] font-semibold text-[color:var(--slate-light)]">{items.length}</span>
      </div>
      <div className="px-3 py-1.5 text-[10px] text-[color:var(--slate-light)]">Total: <span className="font-semibold text-[color:var(--text-main)]">{brl(total)}</span></div>
      <SortableContext items={items.map((i) => i.id!)} strategy={verticalListSortingStrategy}>
        <div className="flex max-h-[calc(100vh-260px)] flex-col gap-2 overflow-y-auto px-2 pb-2 scrollbar-hidden">
          {willReceive && (
            <div className="kb-dropzone" aria-live="polite">
              <MoveRight className="size-3.5" /> Mover para {label}
            </div>
          )}
          {items.map((c) => (
            <SortableCard
              key={c.id}
              client={c}
              landed={landedId === c.id}
              onDelete={onDelete}
              onPresent={onPresent}
              onScope={onScope}
              onFinishOneOff={onFinishOneOff}
              onConvertUpsell={onConvertUpsell}
              showPresent={showPresent}
              onClickCard={onClickCard}
            />
          ))}
          {items.length === 0 && !willReceive && (
            <div className="rounded-md border border-dashed border-[color:var(--border-card)] p-4 text-center text-xs text-[color:var(--slate-light)]">Solte um card aqui</div>
          )}
        </div>
      </SortableContext>
    </div>
  );
}

type CardActions = {
  onDelete?: (id: string) => void;
  onPresent?: (c: Client) => void;
  onScope?: (c: Client) => void;
  onFinishOneOff?: (c: Client) => void;
  onConvertUpsell?: (c: Client) => void;
  showPresent?: boolean;
  onClickCard?: (c: Client) => void;
};

function SortableCard(props: CardActions & { client: Client; landed?: boolean }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: props.client.id! });
  const style: React.CSSProperties = {
    transform: CSS.Translate.toString(transform),
    transition: isDragging ? "none" : transition,
    willChange: isDragging ? "transform, opacity" : "auto",
    transformStyle: "preserve-3d",
    backfaceVisibility: "hidden",
  };
  return (
    <div
      ref={setNodeRef}
      style={style}
      {...attributes}
      {...listeners}
      className={`kb-card ${isDragging ? "kb-card--ghost kb-card--dragging" : ""} ${props.landed ? "kb-card--landed" : ""}`}
    >
      <ClientCard {...props} />
    </div>
  );
}

function daysLeft(due?: number) {
  if (!due) return null;
  // Math.floor: SLA vencido há <24h deve mostrar "vencida" (negativo),
  // não "vence hoje" (que era o resultado de Math.ceil(-0.5) = 0).
  return Math.floor((due - Date.now()) / 86400000);
}

function formatMeetingDate(dtStr?: string) {
  if (!dtStr) return "";
  try {
    const d = new Date(dtStr);
    if (Number.isNaN(d.getTime())) return dtStr;
    return d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
  } catch {
    return dtStr;
  }
}

function ClientCard({ client, onDelete, onPresent, onScope, onFinishOneOff, onConvertUpsell, showPresent, onClickCard, dragging }: CardActions & { client: Client; dragging?: boolean }) {
  const isTransactional = client.revenueType === "transactional";
  const isClient = client.stage === "cliente";
  const inUpsell = client.stage === "upsell";
  const value = isTransactional && !isClient ? (client.oneOffValue ?? 0) : (client.closedValue ?? client.proposalValue ?? client.estimatedValue ?? 0);
  const sla = daysLeft(client.upsellDueAt);
  const r1Date = client.reuniao1Date;
  const r2Date = client.reuniao2Date || client.accountData?.reuniao2Date;

  const badge = inUpsell
    ? { label: "Fila de Upsell", color: "var(--warning, #eab308)" }
    : isTransactional
      ? { label: "Transacional", color: "var(--info)" }
      : isClient
        ? { label: "Cliente Ativo", color: "var(--success)" }
        : { label: "Lead", color: "var(--gold-accent)" };

  return (
    <div
      onClick={() => onClickCard?.(client)}
      className={`glass-card cursor-pointer hover:border-[color:var(--border-glass)] transition-all select-none p-3 ${dragging ? "kb-card--overlay gold-glow" : ""}`}
    >
      <div className="mb-1.5 flex items-center justify-between">
        <span
          className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider"
          style={{ background: `color-mix(in oklab, ${badge.color} 22%, transparent)`, color: badge.color }}
        >
          {inUpsell ? <ArrowUpRight className="size-2.5" /> : isTransactional ? <Zap className="size-2.5" /> : isClient ? <Repeat className="size-2.5" /> : null}
          {badge.label}
        </span>
        {onDelete && (
          <button onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); onDelete(client.id!); }} className="text-[color:var(--slate-light)] transition hover:text-[color:var(--danger)]" aria-label="Excluir">
            <Trash2 className="size-3.5" />
          </button>
        )}
      </div>
      <div data-private className="truncate text-sm font-semibold">{client.name}</div>
      {client.company && <div data-private className="truncate text-xs text-[color:var(--slate-light)]">{client.company}</div>}
      {value > 0 && (
        <div className="mt-2 inline-flex items-center gap-1 rounded-md bg-[color:var(--navy-deep)] px-2 py-1 text-xs font-semibold text-[color:var(--gold-accent)]">
          {brl(value)}
          <span className="text-[9px] font-bold uppercase tracking-wider text-[color:var(--slate-light)]">{isTransactional && !isClient ? "pontual" : "/mês"}</span>
        </div>
      )}
      {r1Date && (
        <div className="mt-1.5 flex items-center gap-1.5 rounded-md border border-[color:var(--gold-accent)]/35 bg-[color:var(--gold-accent)]/10 px-2 py-1 text-[11px] font-semibold text-[color:var(--gold-accent)]">
          <Calendar className="size-3 shrink-0" />
          <span className="truncate">Diagnóstico: {formatMeetingDate(r1Date)}</span>
        </div>
      )}
      {r2Date && (
        <div className="mt-1.5 flex items-center gap-1.5 rounded-md border border-[color:var(--info)]/35 bg-[color:var(--info)]/10 px-2 py-1 text-[11px] font-semibold text-[color:var(--info)]">
          <Calendar className="size-3 shrink-0" />
          <span className="truncate">Proposta: {formatMeetingDate(r2Date)}</span>
        </div>
      )}
      {isTransactional && client.oneOffService && (
        <div className="mt-1.5 truncate text-[11px] text-[color:var(--slate-light)]" title={client.oneOffService}>Serviço: {client.oneOffService}</div>
      )}
      {inUpsell && sla !== null && (
        <div
          className="mt-2 flex items-center gap-1.5 rounded-md px-2 py-1 text-[10px] font-semibold"
          style={{
            background: sla < 0 ? "color-mix(in oklab, var(--danger) 14%, transparent)" : "color-mix(in oklab, var(--gold-accent) 12%, transparent)",
            color: sla < 0 ? "var(--danger)" : "var(--gold-accent)",
          }}
        >
          <Clock className="size-3" />
          {sla < 0 ? `SLA vencida há ${Math.abs(sla)}d` : sla === 0 ? "SLA vence hoje" : `Contatar em ${sla}d`}
        </div>
      )}
      {client.whatsapp && (
        <div className="mt-2 flex items-center gap-1.5 text-[11px] text-[color:var(--slate-light)]">
          <MessageCircle className="size-3" /> {client.whatsapp}
        </div>
      )}
      {(onPresent || onScope || onFinishOneOff || onConvertUpsell) && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {showPresent && onPresent && (
            <button onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); onPresent(client); }} className="flex flex-1 items-center justify-center gap-1 rounded-md border border-[color:var(--border-glass)] px-2 py-1.5 text-[11px] font-medium text-[color:var(--gold-accent)] transition hover:bg-[color:var(--navy-deep)]">
              <Play className="size-3" /> Apresentar
            </button>
          )}
          {isTransactional && isClient && onFinishOneOff && (
            <button onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); onFinishOneOff(client); }} className="flex flex-1 items-center justify-center gap-1 rounded-md border border-[color:var(--info)]/40 bg-[color:var(--info)]/10 px-2 py-1.5 text-[11px] font-medium text-[color:var(--info)] transition hover:bg-[color:var(--info)]/20">
              <CheckCircle2 className="size-3" /> Concluir entrega
            </button>
          )}
          {inUpsell && onConvertUpsell && (
            <button onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); onConvertUpsell(client); }} className="flex flex-1 items-center justify-center gap-1 rounded-md border border-[color:var(--gold-accent)]/50 bg-[color:var(--gold-accent)]/12 px-2 py-1.5 text-[11px] font-semibold text-[color:var(--gold-accent)] transition hover:bg-[color:var(--gold-accent)]/22">
              <ArrowUpRight className="size-3" /> Converter em MRR
            </button>
          )}
          {onScope && (
            <button onPointerDown={(e) => e.stopPropagation()} onClick={(e) => { e.stopPropagation(); onScope(client); }} className="flex flex-1 items-center justify-center gap-1 rounded-md border border-[color:var(--border-card)] px-2 py-1.5 text-[11px] font-medium text-[color:var(--slate-light)] transition hover:bg-[color:var(--navy-deep)] hover:text-[color:var(--text-main)]">
              <FileSpreadsheet className="size-3" /> Escopo
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function LeadDetailsModal({ client, niches, onClose, onPresent, onScope, onDelete }: { client: Client; niches: any[]; onClose: () => void; onPresent?: (c: Client) => void; onScope?: (c: Client) => void; onDelete?: (id: string) => void }) {
  const updateClientMut = useUpdateClient();
  const { notify } = useDialogs();
  const operator = useOperatorStore((s) => s.operator);
  const navigate = useNavigate();

  const [isEditing, setIsEditing] = useState(false);
  const [form, setForm] = useState<Partial<Client>>({ ...client });
  const [isDirty, setIsDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  const updateField = (key: keyof Client, val: any) => {
    setForm((prev) => ({ ...prev, [key]: val }));
    setIsDirty(true);
  };

  const handleSave = async () => {
    if (!form.name?.trim()) return;
    setSaving(true);
    try {
      await updateClientMut.mutateAsync({
        id: String(client.id!),
        patch: form,
        newHistory: [
          {
            at: Date.now(),
            operator,
            action: "Dados do lead atualizados via ficha técnica",
          },
        ],
      });
      notify({ title: "Cadastro do lead atualizado!", tone: "success" });
      setIsDirty(false);
      setIsEditing(false);
    } catch (err: any) {
      notify({ title: "Erro ao salvar", description: err?.message, tone: "danger" });
    } finally {
      setSaving(false);
    }
  };

  const nicheName = niches.find((n) => String(n.id) === String(form.nicheId ?? client.nicheId))?.name || "—";

  return (
    <Modal
      title={`Ficha do Lead: ${client.name}`}
      subtitle={client.company ? `Empresa: ${client.company}` : "Detalhes completos, histórico de movimentações e ações rápidas."}
      onClose={onClose}
      isDirty={isDirty}
      wide
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-2">
          <div className="flex gap-2">
            {onScope && (
              <button className="btn-ghost text-xs" onClick={() => { onClose(); onScope(client); }}>
                <FileSpreadsheet className="size-3.5 mr-1" /> Proposta V3
              </button>
            )}
            {client.stage === "cliente" && (
              <button className="btn-ghost text-xs text-emerald-400" onClick={() => { onClose(); navigate({ to: "/clientes", search: { q: "" } }); }}>
                <Users className="size-3.5 mr-1" /> Ver em Clientes V3
              </button>
            )}
          </div>
          <div className="flex items-center gap-2">
            {isEditing ? (
              <>
                <button className="btn-ghost" onClick={() => { setForm({ ...client }); setIsDirty(false); setIsEditing(false); }} disabled={saving}>Cancelar</button>
                <button className="btn-gold" onClick={handleSave} disabled={saving}>{saving ? "Salvando…" : "Salvar Alterações"}</button>
              </>
            ) : (
              <>
                <button className="btn-ghost" onClick={onClose}>Fechar</button>
                <button className="btn-gold" onClick={() => setIsEditing(true)}>Editar Dados</button>
              </>
            )}
          </div>
        </div>
      }
    >
      <div className="space-y-5 text-left">
        <section className="rounded-xl border border-[color:var(--border-card)] bg-[color:var(--navy-deep)]/60 p-4">
          <h4 className="mb-3 font-display text-xs font-bold uppercase tracking-widest text-[color:var(--gold-accent)]">Identificação & Contato</h4>
          {isEditing ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Nome completo" required>
                <input className="input-field" value={form.name ?? ""} onChange={(e) => updateField("name", e.target.value)} />
              </Field>
              <Field label="Empresa">
                <input className="input-field" value={form.company ?? ""} onChange={(e) => updateField("company", e.target.value)} />
              </Field>
              <Field label="WhatsApp">
                <input className="input-field" value={form.whatsapp ?? ""} onChange={(e) => updateField("whatsapp", maskWhatsapp(e.target.value))} />
              </Field>
              <Field label="E-mail">
                <input className="input-field" value={form.email ?? ""} onChange={(e) => updateField("email", e.target.value)} />
              </Field>
              <Field label="CNPJ / CPF">
                <input className="input-field" value={form.cpfCnpj ?? ""} onChange={(e) => updateField("cpfCnpj", maskCpfCnpj(e.target.value))} />
              </Field>
              <Field label="Responsável">
                <input className="input-field" value={form.responsible ?? ""} onChange={(e) => updateField("responsible", e.target.value)} />
              </Field>
              <Field label="Nicho">
                <SelectField value={form.nicheId ?? ""} onChange={(v) => updateField("nicheId", v)} options={[{ value: "", label: "Selecione…" }, ...niches.map((n) => ({ value: String(n.id), label: n.name }))]} />
              </Field>
              <div className="grid grid-cols-2 gap-2">
                <Field label="Cidade">
                  <input className="input-field" value={form.city ?? ""} onChange={(e) => updateField("city", e.target.value)} />
                </Field>
                <Field label="UF">
                  <input className="input-field uppercase" maxLength={2} value={form.uf ?? ""} onChange={(e) => updateField("uf", e.target.value.toUpperCase())} />
                </Field>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
              <div><span className="block text-[10px] text-[color:var(--slate-light)] uppercase">Nome</span><strong>{client.name}</strong></div>
              <div><span className="block text-[10px] text-[color:var(--slate-light)] uppercase">Empresa</span><span>{client.company || "—"}</span></div>
              <div><span className="block text-[10px] text-[color:var(--slate-light)] uppercase">WhatsApp</span><span>{client.whatsapp || "—"}</span></div>
              <div><span className="block text-[10px] text-[color:var(--slate-light)] uppercase">E-mail</span><span>{client.email || "—"}</span></div>
              <div><span className="block text-[10px] text-[color:var(--slate-light)] uppercase">CNPJ/CPF</span><span>{client.cpfCnpj || "—"}</span></div>
              <div><span className="block text-[10px] text-[color:var(--slate-light)] uppercase">Nicho</span><span>{nicheName}</span></div>
              <div><span className="block text-[10px] text-[color:var(--slate-light)] uppercase">Cidade / UF</span><span>{client.city ? `${client.city}/${client.uf || ""}` : "—"}</span></div>
              <div><span className="block text-[10px] text-[color:var(--slate-light)] uppercase">Responsável</span><span>{client.responsible || "—"}</span></div>
            </div>
          )}
        </section>

        <section className="rounded-xl border border-[color:var(--border-card)] bg-[color:var(--navy-deep)]/60 p-4">
          <h4 className="mb-3 font-display text-xs font-bold uppercase tracking-widest text-[color:var(--gold-accent)]">Valores & Agendamentos</h4>
          {isEditing ? (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field label="Valor Estimado">
                <CurrencyInput value={form.estimatedValue} onChange={(v) => updateField("estimatedValue", v)} />
              </Field>
              <Field label="Valor da Proposta">
                <CurrencyInput value={form.proposalValue} onChange={(v) => updateField("proposalValue", v)} />
              </Field>
              <Field label="Reunião 1 (Diagnóstico)">
                <input type="datetime-local" className="input-field" value={form.reuniao1Date ?? ""} onChange={(e) => updateField("reuniao1Date", e.target.value)} />
              </Field>
              <Field label="Reunião 2 (Proposta)">
                <input type="datetime-local" className="input-field" value={form.reuniao2Date ?? form.accountData?.reuniao2Date ?? ""} onChange={(e) => updateField("reuniao2Date", e.target.value)} />
              </Field>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
              <div><span className="block text-[10px] text-[color:var(--slate-light)] uppercase">Estimado</span><strong className="text-[color:var(--gold-accent)]">{brl(client.estimatedValue ?? 0)}</strong></div>
              <div><span className="block text-[10px] text-[color:var(--slate-light)] uppercase">Proposta</span><strong className="text-[color:var(--gold-accent)]">{brl(client.proposalValue ?? 0)}</strong></div>
              <div>
                <span className="block text-[10px] text-[color:var(--slate-light)] uppercase">Reunião Diagnóstico</span>
                <span>{formatMeetingDate(client.reuniao1Date) || "—"}</span>
                {client.reuniao1Date && (
                  <a
                    href={buildCalendarLink({
                      title: `Diagnóstico (R1) — ${client.name}`,
                      start: new Date(client.reuniao1Date),
                      durationMin: 60,
                      details: `Reunião de Diagnóstico com ${client.company ?? client.name}.`,
                    })}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold text-[color:var(--gold-accent)] hover:underline"
                  >
                    <Calendar className="size-3" /> Adicionar ao calendário
                  </a>
                )}
              </div>
              <div>
                <span className="block text-[10px] text-[color:var(--slate-light)] uppercase">Reunião Proposta</span>
                <span>{formatMeetingDate(client.reuniao2Date || client.accountData?.reuniao2Date) || "—"}</span>
                {(client.reuniao2Date || client.accountData?.reuniao2Date) && (
                  <a
                    href={buildCalendarLink({
                      title: `Proposta (R2) — ${client.name}`,
                      start: new Date(client.reuniao2Date || client.accountData!.reuniao2Date!),
                      durationMin: 60,
                      details: `Reunião de Proposta com ${client.company ?? client.name}.`,
                    })}
                    target="_blank"
                    rel="noreferrer"
                    className="mt-1 inline-flex items-center gap-1 text-[10px] font-bold text-[color:var(--gold-accent)] hover:underline"
                  >
                    <Calendar className="size-3" /> Adicionar ao calendário
                  </a>
                )}
              </div>
            </div>
          )}
        </section>

        <section className="rounded-xl border border-[color:var(--border-card)] bg-[color:var(--navy-deep)]/60 p-4">
          <h4 className="mb-3 font-display text-xs font-bold uppercase tracking-widest text-[color:var(--gold-accent)]">Histórico de Movimentações</h4>
          <div className="max-h-52 overflow-y-auto pr-1">
            <ClientTimeline history={client.history ?? []} />
          </div>
        </section>
      </div>
    </Modal>
  );
}

function Modal({
  title,
  subtitle,
  onClose,
  children,
  footer,
  wide,
  isDirty = false,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  wide?: boolean;
  isDirty?: boolean;
}) {
  const [mounted, setMounted] = useState(false);
  const { confirm } = useDialogs();

  const handleCloseAttempt = async () => {
    if (isDirty) {
      const ok = await confirm({
        title: "Descartar alterações?",
        description: "Existem informações preenchidas no formulário. Se fechar agora, os dados serão perdidos.",
        confirmLabel: "Descartar",
        tone: "danger",
      });
      if (!ok) return;
    }
    onClose();
  };

  useEffect(() => {
    setMounted(true);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        void handleCloseAttempt();
      }
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [isDirty, onClose]);

  if (!mounted) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[90] grid min-h-dvh place-items-center overflow-y-auto bg-[color:var(--modal-backdrop)] p-3 backdrop-blur-sm sm:p-4"
      onClick={handleCloseAttempt}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`glass-card animate-scale-in my-auto flex w-full ${
          wide ? "max-w-3xl" : "max-w-md"
        } max-h-[calc(100dvh-2rem)] flex-col overflow-hidden shadow-2xl`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-4 border-b border-[color:var(--border-card)] px-4 py-3 sm:px-6 sm:py-4">
          <div className="min-w-0">
            <h3 className="font-display text-lg font-semibold leading-tight">{title}</h3>
            {subtitle && <p className="mt-0.5 text-xs text-[color:var(--slate-light)]">{subtitle}</p>}
          </div>
          <button
            aria-label="Fechar"
            onClick={handleCloseAttempt}
            className="shrink-0 rounded-md p-1.5 text-[color:var(--slate-light)] transition hover:bg-[color:var(--navy-deep)] hover:text-[color:var(--text-main)]"
          >
            <X className="size-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">{children}</div>
        {footer && (
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[color:var(--border-card)] bg-[color:var(--navy-deep)]/40 px-4 py-3 sm:px-6">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}

function StageDeltaModal({ client, toStage, niches, onCancel, onSubmit }: { client: Client; toStage: StageKey; niches: any[]; onCancel: () => void; onSubmit: (delta: Record<string, string | number | boolean | null>) => void | Promise<void> }) {
  const { confirm } = useDialogs();
  const allReqs = REQUIREMENTS[toStage] ?? [];
  const reqs = useMemo(() => allReqs.filter((r) => isFieldEmpty(client, r.field)), [allReqs, client]);
  const [values, setValues] = useState<Record<string, any>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);

  const stageLabels: Record<string, string> = {
    diagnostico: "Reunião de Diagnóstico",
    proposta: "Reunião de Proposta",
    cliente: "Cliente Ativo",
    proposta_excluida: "Proposta Excluída",
    proposta_recusada: "Proposta Recusada",
  };

  const confirmCancel = async () => {
    if (Object.keys(values).length > 0) {
      const ok = await confirm({
        title: "Descartar alterações?",
        description: "Você preencheu campos para esta movimentação. Se fechar agora, as informações inseridas serão perdidas.",
        confirmLabel: "Descartar",
        tone: "danger",
      });
      if (!ok) return;
    }
    onCancel();
  };

  const validateAndSubmit = async () => {
    if (submitting) return;
    const errs: Record<string, string> = {};
    for (const r of reqs) {
      const val = values[r.field as string] ?? client[r.field];
      if (val === undefined || val === null || val === "" || (r.type === "number" && (val === undefined || val === null || val === "" || Number.isNaN(val)))) {
        errs[r.field as string] = `${r.label} é obrigatório.`;
      }
    }
    setErrors(errs);
    if (Object.keys(errs).length === 0) {
      setSubmitting(true);
      try {
        await onSubmit(values);
      } finally {
        setSubmitting(false);
      }
    }
  };

  return (
    <Modal title={`Informações pendentes: ${stageLabels[toStage] ?? toStage}`} onClose={confirmCancel} wide
      footer={
        <>
          <button className="btn-ghost" onClick={confirmCancel} disabled={submitting}>Cancelar</button>
          <button className="btn-gold" onClick={validateAndSubmit} disabled={submitting}>
            {submitting ? "Confirmando…" : "Confirmar movimentação"}
          </button>
        </>
      }
    >
      <div className="space-y-3">
        {reqs.length === 0 ? (
          <p className="text-xs text-[color:var(--slate-light)]">Todas as informações necessárias já foram preenchidas previamente.</p>
        ) : (
          reqs.map((r) => (
            <div key={String(r.field)}>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[color:var(--slate-light)]">
                {r.label} <span className="text-[color:var(--gold-accent)]">*</span>
              </label>
              {r.type === "niche" ? (
                <select className="input-field" value={values[r.field as string] ?? client[r.field] ?? ""} onChange={(e) => { setValues((v) => ({ ...v, [r.field]: e.target.value })); setErrors((err) => ({ ...err, [r.field]: "" })); }}>
                  <option value="">Selecione…</option>
                  {niches.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}
                </select>
              ) : r.type === "datetime-local" ? (
                <input type="datetime-local" className="input-field" value={values[r.field as string] ?? client[r.field] ?? ""} onChange={(e) => { setValues((v) => ({ ...v, [r.field]: e.target.value })); setErrors((err) => ({ ...err, [r.field]: "" })); }} />
              ) : r.type === "textarea" ? (
                <textarea rows={3} className="input-field" value={values[r.field as string] ?? client[r.field] ?? ""} onChange={(e) => { setValues((v) => ({ ...v, [r.field]: e.target.value })); setErrors((err) => ({ ...err, [r.field]: "" })); }} />
              ) : r.type === "number" ? (
                <input
                  className="input-field text-right tabular-nums"
                  inputMode="numeric"
                  placeholder="0,00"
                  value={(values[r.field as string] ?? client[r.field]) !== undefined && (values[r.field as string] ?? client[r.field]) !== null
                    ? new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(values[r.field as string] ?? client[r.field])
                    : ""}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, "");
                    setValues((v) => ({ ...v, [r.field]: digits ? Number(digits) / 100 : undefined }));
                    setErrors((err) => ({ ...err, [r.field]: "" }));
                  }}
                />
              ) : r.type === "cpf-cnpj" ? (
                <input className="input-field" value={values[r.field as string] ?? client[r.field] ?? ""} onChange={(e) => { setValues((v) => ({ ...v, [r.field]: maskCpfCnpj(e.target.value) })); setErrors((err) => ({ ...err, [r.field]: "" })); }} />
              ) : (
                <input className="input-field" value={values[r.field as string] ?? client[r.field] ?? ""} onChange={(e) => { setValues((v) => ({ ...v, [r.field]: e.target.value })); setErrors((err) => ({ ...err, [r.field]: "" })); }} />
              )}
              {errors[r.field as string] && (
                <p className="mt-1 text-[11px] text-[color:var(--danger)]">{errors[r.field as string]}</p>
              )}
            </div>
          ))
        )}
      </div>
    </Modal>
  );
}

function NewRecordModal({ kind, onClose }: { kind: "lead" | "cliente"; onClose: () => void }) {
  const { data: niches = [] } = useNiches();
  const { data: planos = [] } = usePlanosComerciais();
  const createClientMut = useCreateClient();
  const operator = useOperatorStore((s) => s.operator);
  const [f, setF] = useState<Partial<Client>>({ responsible: operator });
  const [revenueType, setRevenueType] = useState<RevenueType>(kind === "cliente" ? "transactional" : "recurring");
  const [selectedPlanCode, setSelectedPlanCode] = useState<string>("");
  const isOneOff = kind === "cliente" && revenueType === "transactional";
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  useEffect(() => { nameRef.current?.focus(); }, []);

  const validate = () => {
    const e: Record<string, string> = {};
    if (!f.name?.trim()) e.name = "Nome é obrigatório";
    if (f.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(f.email)) e.email = "E-mail inválido";
    if (kind === "cliente" && !f.cpfCnpj?.trim()) e.cpfCnpj = "CNPJ/CPF é obrigatório para cliente ativo";
    if (isOneOff && !f.oneOffService?.trim()) e.oneOffService = "Descreva o serviço pontual vendido";
    if (isOneOff && !f.oneOffValue) e.oneOffValue = "Informe o valor da venda pontual";
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const save = async () => {
    if (!validate() || saving) return;
    const name = f.name?.trim();
    if (!name) return;
    setSaving(true);
    const now = Date.now();
    const client: Client = {
      name,
      company: f.company?.trim() || undefined,
      whatsapp: f.whatsapp || undefined,
      email: f.email?.trim() || undefined,
      cpfCnpj: f.cpfCnpj || undefined,
      city: f.city?.trim() || undefined,
      uf: f.uf?.trim().toUpperCase() || undefined,
      nicheId: f.nicheId || undefined,
      responsible: f.responsible?.trim() || operator,
      estimatedValue: kind === "lead" ? f.estimatedValue : undefined,
      closedValue: kind === "cliente" && !isOneOff ? f.closedValue : undefined,
      revenueType: kind === "lead" ? "recurring" : revenueType,
      lifecycleStage:
        kind === "lead" ? "lead" : isOneOff ? "transactional_customer" : "recurring_customer",
      oneOffService: isOneOff ? f.oneOffService?.trim() : undefined,
      oneOffValue: isOneOff ? f.oneOffValue : undefined,
      oneOffAt: isOneOff ? now : undefined,
      upsellDueAt: isOneOff ? now + UPSELL_SLA_DAYS * 86400000 : undefined,
      stage: kind === "lead" ? "lead" : "cliente",
      order: now,
      history: [
        {
          at: now,
          operator,
          action:
            kind === "lead"
              ? "Novo lead criado"
              : isOneOff
                ? "Novo cliente transacional criado"
                : "Novo cliente ativo criado",
        },
      ],
      createdAt: now,
      updatedAt: now,
    };
    try {
      await createClientMut.mutateAsync(client);
      onClose();
    } catch (err) {
      console.error(err);
      setErrors({ _root: "Falha ao salvar. Tente novamente." });
      setSaving(false);
    }
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
      e.preventDefault();
      void save();
    }
  };

  const isLead = kind === "lead";
  return (
    <Modal
      title={isLead ? "Cadastrar Novo Lead" : "Cadastrar Novo Cliente Transacional / Pontual"}
      subtitle={isLead ? "Entra direto na coluna Qualificação do funil." : "Cadastre serviços pontuais (iscas/uma vez) no Kanban. Para novos contratos recorrentes completos, utilize a aba Clientes V3."}
      onClose={onClose}
      wide
      footer={
        <>
          {errors._root && <span className="mr-auto text-xs text-[color:var(--danger)]">{errors._root}</span>}
          <span className="mr-auto hidden text-[10px] uppercase tracking-wider text-[color:var(--slate-light)] sm:inline">Esc para cancelar · Ctrl+Enter para salvar</span>
          <button className="btn-ghost" onClick={onClose} disabled={saving}>Cancelar</button>
          <button className="btn-gold" onClick={save} disabled={saving}>{saving ? "Salvando…" : "Salvar cadastro"}</button>
        </>
      }
    >
      <div onKeyDown={onKeyDown} className="space-y-6 text-left">
        <FieldGroup title="Identificação">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Nome completo" required error={errors.name}>
              <input ref={nameRef} className="input-field" placeholder="Ex.: Dra. Ana Souza" value={f.name ?? ""} onChange={(e) => setF({ ...f, name: e.target.value })} />
            </Field>
            <Field label="Empresa / Clínica">
              <input className="input-field" placeholder="Razão social ou nome fantasia" value={f.company ?? ""} onChange={(e) => setF({ ...f, company: e.target.value })} />
            </Field>
          </div>
        </FieldGroup>

        <FieldGroup title="Contato">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="WhatsApp">
              <input className="input-field" placeholder="(00) 00000-0000" value={f.whatsapp ?? ""} onChange={(e) => setF({ ...f, whatsapp: maskWhatsapp(e.target.value) })} />
            </Field>
            <Field label="E-mail" error={errors.email}>
              <input className="input-field" placeholder="nome@empresa.com" type="email" value={f.email ?? ""} onChange={(e) => setF({ ...f, email: e.target.value })} />
            </Field>
            <Field label="CNPJ / CPF" required={!isLead} error={errors.cpfCnpj}>
              <input className="input-field" placeholder="00.000.000/0000-00" value={f.cpfCnpj ?? ""} onChange={(e) => setF({ ...f, cpfCnpj: maskCpfCnpj(e.target.value) })} />
            </Field>
            <div className="grid grid-cols-[1fr_88px] gap-2">
              <Field label="Cidade">
                <input className="input-field" placeholder="Cidade" value={f.city ?? ""} onChange={(e) => setF({ ...f, city: e.target.value })} />
              </Field>
              <Field label="UF">
                <input className="input-field uppercase" maxLength={2} placeholder="UF" value={f.uf ?? ""} onChange={(e) => setF({ ...f, uf: e.target.value.replace(/[^a-zA-Z]/g, "").slice(0, 2) })} />
              </Field>
            </div>
          </div>
        </FieldGroup>

        <FieldGroup title="Comercial & Proposta">
          {!isLead && (
            <div className="mb-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <RevenueTypeOption
                active={revenueType === "transactional"}
                onClick={() => setRevenueType("transactional")}
                icon={<Zap className="size-3.5" />}
                title="Cliente transacional (Venda Pontual)"
                description="Serviço pontual (isca) — soma como extra e vira upsell."
              />
              <RevenueTypeOption
                active={revenueType === "recurring"}
                onClick={() => setRevenueType("recurring")}
                icon={<Repeat className="size-3.5" />}
                title="Receita recorrente (MRR)"
                description="Gestão de tráfego — soma no MRR do mês."
              />
            </div>
          )}
          {isLead && (
            <div className="mb-3">
              <Field label="Pré-selecionar Plano Comercial de Proposta">
                <SelectField
                  value={selectedPlanCode}
                  onChange={(code) => {
                    setSelectedPlanCode(code);
                    const p = planos.find((item) => item.code === code);
                    if (p) {
                      const totalVal = (Number(p.assessoria) || 0) + (Number(p.combustivelGoogle) || 0) + (Number(p.combustivelMeta) || 0);
                      setF((prev) => ({ ...prev, estimatedValue: totalVal > 0 ? totalVal : (p.price || 0) }));
                    }
                  }}
                  options={[
                    { value: "", label: "Nenhum (Valor estimado livre)" },
                    ...planos.map((p) => {
                      const total = (Number(p.assessoria) || 0) + (Number(p.combustivelGoogle) || 0) + (Number(p.combustivelMeta) || 0) || (p.price || 0);
                      return {
                        value: p.code,
                        label: `${p.name} (${p.code}) — ${brl(total)}`,
                      };
                    }),
                  ]}
                />
              </Field>
            </div>
          )}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <Field label="Nicho">
              <SelectField
                value={f.nicheId ?? ""}
                onChange={(v) => setF({ ...f, nicheId: v || undefined })}
                options={[{ value: "", label: "Selecione o nicho…" }, ...niches.map((n) => ({ value: String(n.id), label: n.name }))]}
              />
            </Field>
            <Field label="Responsável">
              <input className="input-field" placeholder={operator} value={f.responsible ?? ""} onChange={(e) => setF({ ...f, responsible: e.target.value })} />
            </Field>
            {isLead ? (
              <Field label="Valor Estimado">
                <CurrencyInput value={f.estimatedValue} onChange={(v) => setF({ ...f, estimatedValue: v })} />
              </Field>
            ) : isOneOff ? (
              <Field label="Valor da venda pontual" required error={errors.oneOffValue}>
                <CurrencyInput value={f.oneOffValue} onChange={(v) => setF({ ...f, oneOffValue: v })} />
              </Field>
            ) : (
              <Field label="Valor Real Fechado (mensal)">
                <CurrencyInput value={f.closedValue} onChange={(v) => setF({ ...f, closedValue: v })} />
              </Field>
            )}
            {isOneOff && (
              <Field label="Serviço pontual" required error={errors.oneOffService}>
                <input className="input-field" placeholder="Ex.: Criação da Ficha do Google" value={f.oneOffService ?? ""} onChange={(e) => setF({ ...f, oneOffService: e.target.value })} />
              </Field>
            )}
          </div>
          {isOneOff && (
            <p className="mt-3 flex items-start gap-1.5 rounded-md border border-[color:var(--info)]/35 bg-[color:var(--info)]/10 p-2.5 text-[11px] text-[color:var(--info)]">
              <Zap className="mt-0.5 size-3 shrink-0" />
              Receita pontual não entra no MRR: aparece no Dashboard como “+ extras do mês” e abre uma SLA de {UPSELL_SLA_DAYS} dias na Fila de Upsell.
            </p>
          )}
        </FieldGroup>
      </div>
    </Modal>
  );
}

function FieldGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section>
      <h4 className="mb-3 font-display text-[10px] font-bold uppercase tracking-[0.18em] text-[color:var(--gold-accent)]">{title}</h4>
      {children}
    </section>
  );
}

function Field({ label, required, error, children }: { label: string; required?: boolean; error?: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[color:var(--slate-light)]">
        <span>{label}</span>
        {required && <span className="text-[color:var(--gold-accent)]">*</span>}
      </label>
      {children}
      {error && <p className="mt-1 text-[11px] text-[color:var(--danger)]">{error}</p>}
    </div>
  );
}

function SelectField({ value, onChange, options }: { value: string | number; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  return (
    <div className="relative">
      <select
        className="input-field appearance-none pr-9"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
      <ChevronRight className="pointer-events-none absolute right-3 top-1/2 size-4 -translate-y-1/2 rotate-90 text-[color:var(--slate-light)]" />
    </div>
  );
}

function CurrencyInput({ value, onChange }: { value: number | undefined; onChange: (v: number | undefined) => void }) {
  // Estado de texto próprio: evita corromper o montante ao editar um valor
  // pré-preenchido (o display formatado "1.500,00" era re-parseado a cada tecla).
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState("");
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs font-semibold text-[color:var(--slate-light)]">R$</span>
      <input
        className="input-field pl-9 text-right tabular-nums"
        inputMode="numeric"
        placeholder="0,00"
        value={focused ? draft : value !== undefined && value !== null ? new Intl.NumberFormat("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(value) : ""}
        onFocus={() => {
          setFocused(true);
          setDraft(value !== undefined && value !== null ? String(value).replace(".", ",") : "");
        }}
        onBlur={() => setFocused(false)}
        onChange={(e) => {
          const raw = e.target.value;
          setDraft(raw);
          const digits = raw.replace(/\D/g, "");
          if (!digits) return onChange(undefined);
          onChange(Number(digits) / 100);
        }}
      />
    </div>
  );
}

function ManageColumnsModal({ onClose }: { onClose: () => void }) {
  const { data: columns = [] } = usePipelineColumns();
  const { data: clients = [] } = useClients();
  const upsertColumnsMut = useUpsertPipelineColumns();
  const { confirm, notify } = useDialogs();

  const [localColumns, setLocalColumns] = useState<PipelineColumn[]>(() =>
    columns.slice().sort((a, b) => a.order - b.order)
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLocalColumns(columns.slice().sort((a, b) => a.order - b.order));
  }, [columns]);

  const isSystemColumn = (key: string) => DEFAULT_COLUMNS.some((d) => d.key === key);

  const updateLocally = (index: number, patch: Partial<PipelineColumn>) => {
    setLocalColumns((prev) => {
      const next = prev.slice();
      next[index] = { ...next[index], ...patch };
      return next;
    });
  };

  const addColumn = () => {
    const newKey = `custom_${Date.now().toString(36)}`;
    const newCol: PipelineColumn = {
      key: newKey,
      label: "Nova Coluna",
      color: "#a855f7",
      order: localColumns.length,
    };
    setLocalColumns((prev) => [...prev, newCol]);
  };

  const removeColumn = async (index: number) => {
    const col = localColumns[index];
    if (isSystemColumn(col.key)) return;

    const clientsInCol = clients.filter((c) => c.stage === col.key);
    if (clientsInCol.length > 0) {
      const ok = await confirm({
        title: `Excluir coluna "${col.label}"?`,
        description: `Existem ${clientsInCol.length} registro(s) nesta coluna. Ao salvá-la como excluída, esses cards precisarão ser movidos no Kanban.`,
        confirmLabel: "Remover coluna",
        tone: "danger",
      });
      if (!ok) return;
    }

    setLocalColumns((prev) => {
      const filtered = prev.filter((_, i) => i !== index);
      return filtered.map((c, i) => ({ ...c, order: i }));
    });
  };

  const move = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= localColumns.length) return;
    setLocalColumns((prev) => {
      const list = prev.slice();
      const [item] = list.splice(index, 1);
      list.splice(target, 0, item);
      return list.map((c, i) => ({ ...c, order: i }));
    });
  };

  const reset = () => {
    const updated = localColumns
      .map((c) => {
        const def = DEFAULT_COLUMNS.findIndex((d) => d.key === c.key);
        return def >= 0 ? { ...c, order: def } : c;
      })
      .sort((a, b) => a.order - b.order);
    setLocalColumns(updated);
  };

  const handleSave = async () => {
    if (localColumns.some((c) => !c.label.trim())) {
      setError("Todas as colunas precisam ter um nome válido.");
      return;
    }
    if (localColumns.length === 0) {
      setError("Você deve manter pelo menos uma coluna.");
      return;
    }
    setError(null);
    setSaving(true);
    try {
      await upsertColumnsMut.mutateAsync(localColumns);
      notify({ title: "Colunas salvas", tone: "success" });
      onClose();
    } catch (e: any) {
      setError(e?.message ?? "Erro ao salvar colunas.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title="Gerenciar Colunas"
      subtitle="Adicione, remova e reordene as etapas do funil comercial."
      onClose={onClose}
      wide
      footer={
        <>
          <button className="btn-ghost mr-auto" onClick={reset}>Restaurar ordem padrão</button>
          <button className="btn-ghost" onClick={onClose} disabled={saving}>Cancelar</button>
          <button className="btn-gold" onClick={handleSave} disabled={saving}>
            {saving ? "Salvando…" : "Salvar alterações"}
          </button>
        </>
      }
    >
      <div className="mb-3 flex items-center justify-between">
        <span className="text-xs text-[color:var(--slate-light)]">{localColumns.length} colunas configuradas</span>
        <button className="btn-ghost inline-flex items-center gap-1.5 text-xs" onClick={addColumn}>
          <Plus className="size-3.5" /> Nova Coluna
        </button>
      </div>

      {error && (
        <div className="mb-3 rounded-md border border-[color:var(--danger)]/40 bg-[color:var(--danger)]/10 p-2.5 text-xs text-[color:var(--danger)]">
          {error}
        </div>
      )}

      <div className="space-y-2">
        {localColumns.map((c, i) => {
          const isSys = isSystemColumn(c.key);
          return (
            <div key={c.id ?? c.key} className="flex items-center gap-2 rounded-md border border-[color:var(--border-card)] bg-[color:var(--navy-deep)] p-2">
              <span className="grid size-7 shrink-0 place-items-center rounded-md bg-[color:var(--surface-raised)] font-display text-[11px] text-[color:var(--slate-light)]">{i + 1}</span>
              <input type="color" value={c.color} onChange={(e) => updateLocally(i, { color: e.target.value })} className="h-8 w-10 cursor-pointer rounded" aria-label={`Cor da coluna ${c.label}`} />
              <input className="input-field" value={c.label} onChange={(e) => updateLocally(i, { label: e.target.value })} aria-label={`Nome da coluna ${c.label}`} />
              <div className="flex shrink-0 items-center gap-1">
                <div className="flex flex-col gap-0.5">
                  <button
                    onClick={() => move(i, -1)}
                    disabled={i === 0}
                    aria-label={`Mover ${c.label} para a esquerda`}
                    className="tap grid size-6 place-items-center rounded border border-[color:var(--border-card)] text-[color:var(--slate-light)] transition hover:border-[color:var(--gold-accent)] hover:text-[color:var(--gold-accent)] disabled:opacity-25"
                  >
                    <ChevronUp className="size-3.5" />
                  </button>
                  <button
                    onClick={() => move(i, 1)}
                    disabled={i === localColumns.length - 1}
                    aria-label={`Mover ${c.label} para a direita`}
                    className="tap grid size-6 place-items-center rounded border border-[color:var(--border-card)] text-[color:var(--slate-light)] transition hover:border-[color:var(--gold-accent)] hover:text-[color:var(--gold-accent)] disabled:opacity-25"
                  >
                    <ChevronDown className="size-3.5" />
                  </button>
                </div>
                {!isSys ? (
                  <button
                    onClick={() => removeColumn(i)}
                    title="Excluir coluna personalizada"
                    aria-label={`Excluir coluna ${c.label}`}
                    className="grid size-8 place-items-center rounded border border-[color:var(--danger)]/40 bg-[color:var(--danger)]/10 text-[color:var(--danger)] transition hover:bg-[color:var(--danger)]/20"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                ) : (
                  <span className="grid size-8 place-items-center rounded border border-transparent text-[10px] text-[color:var(--slate-light)]" title="Coluna do sistema (não pode ser excluída)">
                    —
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-xs text-[color:var(--slate-light)]">A ordem acima é a ordem das colunas no funil (da esquerda para a direita). Colunas do sistema não podem ser removidas.</p>
    </Modal>
  );
}

declare module "@tanstack/react-router" {
  interface FileRoutesByPath {
    "/escopos": { id: "/escopos"; path: "/escopos"; fullPath: "/escopos" };
  }
}

function RevenueTypeOption({ active, onClick, icon, title, description }: { active: boolean; onClick: () => void; icon: React.ReactNode; title: string; description: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-lg border p-3 text-left transition ${
        active
          ? "border-[color:var(--gold-accent)] bg-[color:var(--gold-accent)]/10"
          : "border-[color:var(--border-card)] hover:border-[color:var(--border-glass)] hover:bg-[color:var(--navy-deep)]"
      }`}
    >
      <span className={`flex items-center gap-1.5 text-xs font-bold ${active ? "text-[color:var(--gold-accent)]" : "text-[color:var(--text-main)]"}`}>
        {icon} {title}
      </span>
      <span className="mt-1 block text-[11px] leading-snug text-[color:var(--slate-light)]">{description}</span>
    </button>
  );
}

function UpsellConvertModal({ client, onClose, onConfirm }: { client: Client; onClose: () => void; onConfirm: (mrr: number) => void | Promise<void> }) {
  const [mrr, setMrr] = useState<number | undefined>(client.closedValue ?? undefined);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  return (
    <Modal
      title="Converter upsell em contrato recorrente"
      subtitle={`${client.name} deixa a fila de upsell e passa a compor o MRR.`}
      onClose={onClose}
      footer={
        <>
          <button className="btn-ghost" onClick={onClose} disabled={submitting}>Cancelar</button>
          <button
            className="btn-gold"
            disabled={submitting}
            onClick={async () => {
              if (!mrr) return setError("Informe o valor mensal do contrato.");
              setSubmitting(true);
              try {
                await onConfirm(mrr);
              } finally {
                setSubmitting(false);
              }
            }}
          >
            {submitting ? "Converting..." : "Converter em MRR"}
          </button>
        </>
      }
    >
      <div className="space-y-4">
        {client.oneOffService && (
          <div className="rounded-lg border border-[color:var(--border-card)] bg-[color:var(--navy-deep)] p-3 text-xs text-[color:var(--slate-light)]">
            Entrada pela isca: <span className="font-semibold text-[color:var(--text-main)]">{client.oneOffService}</span>
            {client.oneOffValue ? <> · {brl(client.oneOffValue)} pontual</> : null}
          </div>
        )}
        <Field label="Mensalidade do contrato de tráfego" required error={error ?? undefined}>
          <CurrencyInput value={mrr} onChange={(v) => { setMrr(v); setError(null); }} />
        </Field>
        <p className="text-[11px] text-[color:var(--slate-light)]">A receita pontual já registrada permanece no histórico do mês em que foi faturada.</p>
      </div>
    </Modal>
  );
}
