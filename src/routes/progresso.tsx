import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragStartEvent,
  useDroppable,
} from "@dnd-kit/core";
import { useSortable, SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ChevronLeft, ChevronRight, Play, FileSpreadsheet, Trash2, Plus, Settings, X, MessageCircle } from "lucide-react";

import { db, ensureSeed, type Client, type StageKey } from "@/lib/db";
import { useOperatorStore } from "@/lib/stores/operator-store";
import { brl, parseBRLInput } from "@/lib/utils/currency";
import { maskCpfCnpj, maskWhatsapp } from "@/lib/utils/mask";

export const Route = createFileRoute("/progresso")({
  head: () => ({
    meta: [
      { title: "Funil Comercial — SaaS Método V3" },
      { name: "description", content: "Pipeline Kanban com 8 estágios, arraste e ações rápidas." },
      { property: "og:title", content: "Funil Comercial" },
      { property: "og:description", content: "Pipeline Kanban comercial completo." },
    ],
  }),
  component: ProgressoPage,
});

type DeltaRequirement = { field: keyof Client; label: string; type: "text" | "number" | "cpf-cnpj" | "textarea" | "niche" }[];

const REQUIREMENTS: Partial<Record<StageKey, DeltaRequirement>> = {
  diagnostico: [
    { field: "nicheId", label: "Nicho de Atuação", type: "niche" },
    { field: "estimatedValue", label: "Valor Estimado (R$)", type: "number" },
    { field: "responsible", label: "Responsável", type: "text" },
  ],
  proposta: [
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

function ProgressoPage() {
  const columns = useLiveQuery(() => db.pipelineColumns.orderBy("order").toArray(), []) ?? [];
  const clients = useLiveQuery(() => db.clients.toArray(), []) ?? [];
  const niches = useLiveQuery(() => db.niches.toArray(), []) ?? [];
  const operator = useOperatorStore((s) => s.operator);
  const navigate = useNavigate();

  useEffect(() => { ensureSeed(); }, []);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [pendingMove, setPendingMove] = useState<{ client: Client; toStage: StageKey } | null>(null);
  const [showNew, setShowNew] = useState<"lead" | "cliente" | null>(null);
  const [showColumns, setShowColumns] = useState(false);

  const grouped = useMemo(() => {
    const map = new Map<StageKey, Client[]>();
    for (const col of columns) map.set(col.key, []);
    for (const c of clients.sort((a, b) => a.order - b.order)) {
      if (map.has(c.stage)) map.get(c.stage)!.push(c);
    }
    return map;
  }, [columns, clients]);

  const activeClient = clients.find((c) => c.id === activeId) ?? null;

  const missingRequired = (client: Client, toStage: StageKey) => {
    const reqs = REQUIREMENTS[toStage];
    if (!reqs) return false;
    return reqs.some((r) => {
      const v = client[r.field];
      return v === undefined || v === null || v === "" || (r.type === "number" && !v);
    });
  };

  const performMove = async (client: Client, toStage: StageKey, delta?: Record<string, unknown>) => {
    const patch: Partial<Client> = { stage: toStage, updatedAt: Date.now(), ...(delta ?? {}) };
    const history = [
      ...client.history,
      { at: Date.now(), operator, action: "move", from: client.stage, to: toStage, delta },
    ];
    await db.clients.update(client.id!, { ...patch, history });
  };

  const onDragStart = (e: DragStartEvent) => setActiveId(Number(e.active.id));
  const onDragEnd = async (e: DragEndEvent) => {
    setActiveId(null);
    const { active, over } = e;
    if (!over) return;
    const overId = String(over.id);
    if (!overId.startsWith("col:")) return;
    const toStage = overId.slice(4) as StageKey;
    const client = clients.find((c) => c.id === Number(active.id));
    if (!client || client.stage === toStage) return;
    if (missingRequired(client, toStage)) {
      setPendingMove({ client, toStage });
      return;
    }
    await performMove(client, toStage);
  };

  const deleteClient = async (id: number) => {
    if (!confirm("Excluir este cadastro?")) return;
    await db.clients.delete(id);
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
          <button className="btn-ghost inline-flex items-center gap-2" onClick={() => setShowColumns(true)}>
            <Settings className="size-4" /> Colunas
          </button>
        </div>
      </div>

      <div className="relative">
        <HoverArrow direction="left" scrollRef={scrollRef} />
        <HoverArrow direction="right" scrollRef={scrollRef} />
        <div ref={scrollRef} className="kanban-scroll flex gap-3 pb-3">
          <DndContext sensors={sensors} onDragStart={onDragStart} onDragEnd={onDragEnd}>
            {columns.map((col) => (
              <Column
                key={col.key}
                stage={col.key}
                label={col.label}
                color={col.color}
                items={grouped.get(col.key) ?? []}
                onDelete={deleteClient}
                onPresent={(c) => {
                  const nicheId = c.nicheId ?? niches[0]?.id;
                  db.templates.where("type").equals(col.key === "proposta" ? "RN2" : "RN1").first().then((tpl) => {
                    if (!tpl) { alert("Cadastre um template primeiro."); return; }
                    navigate({ to: "/templates/$id/apresentar", params: { id: String(tpl.id) }, search: { clientId: c.id!, nicheId: nicheId ?? 0 } });
                  });
                }}
                onScope={(c) => navigate({ to: "/escopos", search: { clientId: c.id! } })}
                showPresent={col.key === "diagnostico" || col.key === "proposta"}
              />
            ))}
            <DragOverlay>
              {activeClient && <ClientCard client={activeClient} dragging />}
            </DragOverlay>
          </DndContext>
        </div>
      </div>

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

function HoverArrow({ direction, scrollRef }: { direction: "left" | "right"; scrollRef: React.RefObject<HTMLDivElement | null> }) {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const check = () => setShow(el.scrollWidth > el.clientWidth);
    check();
    const ro = new ResizeObserver(check);
    ro.observe(el);
    // Also react to children being added/removed (new columns/cards) which
    // changes scrollWidth without triggering ResizeObserver on the container.
    const mo = new MutationObserver(check);
    mo.observe(el, { childList: true, subtree: true });
    return () => { ro.disconnect(); mo.disconnect(); };
  }, [scrollRef]);
  if (!show) return null;
  const Icon = direction === "left" ? ChevronLeft : ChevronRight;
  return (
    <button
      onMouseEnter={() => {
        const el = scrollRef.current; if (!el) return;
        const id = setInterval(() => el.scrollBy({ left: direction === "left" ? -20 : 20, behavior: "auto" }), 16);
        (window as any).__kbTimer = id;
      }}
      onMouseLeave={() => clearInterval((window as any).__kbTimer)}
      className={`absolute top-1/2 z-20 grid size-10 -translate-y-1/2 place-items-center rounded-full border border-[color:var(--border-glass)] bg-[color:var(--navy-surface)]/90 text-[color:var(--gold-accent)] shadow-lg backdrop-blur ${direction === "left" ? "left-1" : "right-1"}`}
      aria-label={direction === "left" ? "Rolar para esquerda" : "Rolar para direita"}
    >
      <Icon className="size-5" />
    </button>
  );
}

function Column({ stage, label, color, items, onDelete, onPresent, onScope, showPresent }: {
  stage: StageKey; label: string; color: string; items: Client[];
  onDelete: (id: number) => void; onPresent: (c: Client) => void; onScope: (c: Client) => void; showPresent: boolean;
}) {
  const { setNodeRef, isOver } = useDroppable({ id: `col:${stage}` });
  const total = items.reduce((s, c) => s + (c.closedValue ?? c.proposalValue ?? c.estimatedValue ?? 0), 0);
  return (
    <div ref={setNodeRef} className={`flex w-[280px] shrink-0 flex-col rounded-xl border bg-[color:var(--navy-surface)] transition ${isOver ? "border-[color:var(--gold-accent)]" : "border-[color:var(--border-card)]"}`}>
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
          {items.map((c) => (
            <SortableCard key={c.id} client={c} onDelete={onDelete} onPresent={onPresent} onScope={onScope} showPresent={showPresent} />
          ))}
          {items.length === 0 && <div className="rounded-md border border-dashed border-[color:var(--border-card)] p-4 text-center text-xs text-[color:var(--slate-light)]">Solte um card aqui</div>}
        </div>
      </SortableContext>
    </div>
  );
}

function SortableCard(props: { client: Client; onDelete: (id: number) => void; onPresent: (c: Client) => void; onScope: (c: Client) => void; showPresent: boolean }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: props.client.id! });
  const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.4 : 1 };
  return (
    <div ref={setNodeRef} style={style} {...attributes} {...listeners}>
      <ClientCard {...props} />
    </div>
  );
}

function ClientCard({ client, onDelete, onPresent, onScope, showPresent, dragging }: { client: Client; onDelete?: (id: number) => void; onPresent?: (c: Client) => void; onScope?: (c: Client) => void; showPresent?: boolean; dragging?: boolean }) {
  const isClient = client.stage === "cliente";
  const value = client.closedValue ?? client.proposalValue ?? client.estimatedValue ?? 0;
  return (
    <div className={`glass-card select-none p-3 ${dragging ? "gold-glow" : ""}`}>
      <div className="mb-1.5 flex items-center justify-between">
        <span
          className="rounded-full px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider"
          style={{ background: isClient ? "color-mix(in oklab, var(--success) 25%, transparent)" : "color-mix(in oklab, var(--gold-accent) 25%, transparent)", color: isClient ? "var(--success)" : "var(--gold-accent)" }}
        >
          {isClient ? "Cliente Ativo" : "Lead"}
        </span>
        {onDelete && (
          <button onPointerDown={(e) => e.stopPropagation()} onClick={() => onDelete(client.id!)} className="text-[color:var(--slate-light)] hover:text-[color:var(--danger)]" aria-label="Excluir">
            <Trash2 className="size-3.5" />
          </button>
        )}
      </div>
      <div className="truncate text-sm font-semibold">{client.name}</div>
      {client.company && <div className="truncate text-xs text-[color:var(--slate-light)]">{client.company}</div>}
      {value > 0 && (
        <div className="mt-2 inline-flex rounded-md bg-[color:var(--navy-deep)] px-2 py-1 text-xs font-semibold text-[color:var(--gold-accent)]">{brl(value)}</div>
      )}
      {client.whatsapp && (
        <div className="mt-2 flex items-center gap-1.5 text-[11px] text-[color:var(--slate-light)]">
          <MessageCircle className="size-3" /> {client.whatsapp}
        </div>
      )}
      {(onPresent || onScope) && (
        <div className="mt-3 flex gap-1.5">
          {showPresent && onPresent && (
            <button onPointerDown={(e) => e.stopPropagation()} onClick={() => onPresent(client)} className="flex flex-1 items-center justify-center gap-1 rounded-md border border-[color:var(--border-glass)] px-2 py-1.5 text-[11px] font-medium text-[color:var(--gold-accent)] hover:bg-[color:var(--navy-deep)]">
              <Play className="size-3" /> Apresentar
            </button>
          )}
          {onScope && (
            <button onPointerDown={(e) => e.stopPropagation()} onClick={() => onScope(client)} className="flex flex-1 items-center justify-center gap-1 rounded-md border border-[color:var(--border-card)] px-2 py-1.5 text-[11px] font-medium text-[color:var(--slate-light)] hover:bg-[color:var(--navy-deep)] hover:text-[color:var(--text-main)]">
              <FileSpreadsheet className="size-3" /> Escopo
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <div className={`glass-card w-full ${wide ? "max-w-2xl" : "max-w-md"} max-h-[90vh] overflow-y-auto`} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-[color:var(--border-card)] px-5 py-3">
          <h3 className="font-display font-semibold">{title}</h3>
          <button onClick={onClose} className="text-[color:var(--slate-light)] hover:text-[color:var(--text-main)]"><X className="size-4" /></button>
        </div>
        <div className="p-5">{children}</div>
      </div>
    </div>
  );
}

function StageDeltaModal({ client, toStage, niches, onCancel, onSubmit }: { client: Client; toStage: StageKey; niches: any[]; onCancel: () => void; onSubmit: (delta: Record<string, unknown>) => void }) {
  const reqs = REQUIREMENTS[toStage] ?? [];
  const [values, setValues] = useState<Record<string, any>>({});
  return (
    <Modal title={`Complete os dados para mover: ${toStage}`} onClose={onCancel}>
      <div className="space-y-3">
        {reqs.map((r) => (
          <div key={String(r.field)}>
            <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[color:var(--slate-light)]">{r.label}</label>
            {r.type === "niche" ? (
              <select className="input-field" value={values[r.field as string] ?? ""} onChange={(e) => setValues((v) => ({ ...v, [r.field]: Number(e.target.value) }))}>
                <option value="">Selecione…</option>
                {niches.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}
              </select>
            ) : r.type === "textarea" ? (
              <textarea rows={3} className="input-field" value={values[r.field as string] ?? ""} onChange={(e) => setValues((v) => ({ ...v, [r.field]: e.target.value }))} />
            ) : r.type === "number" ? (
              <input className="input-field" inputMode="numeric" value={values[r.field as string] !== undefined ? brl(values[r.field as string]) : ""} onChange={(e) => setValues((v) => ({ ...v, [r.field]: parseBRLInput(e.target.value) }))} />
            ) : r.type === "cpf-cnpj" ? (
              <input className="input-field" value={values[r.field as string] ?? ""} onChange={(e) => setValues((v) => ({ ...v, [r.field]: maskCpfCnpj(e.target.value) }))} />
            ) : (
              <input className="input-field" value={values[r.field as string] ?? ""} onChange={(e) => setValues((v) => ({ ...v, [r.field]: e.target.value }))} />
            )}
          </div>
        ))}
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <button className="btn-ghost" onClick={onCancel}>Cancelar</button>
        <button className="btn-gold" onClick={() => onSubmit(values)}>Confirmar movimentação</button>
      </div>
    </Modal>
  );
}

function NewRecordModal({ kind, onClose }: { kind: "lead" | "cliente"; onClose: () => void }) {
  const niches = useLiveQuery(() => db.niches.toArray(), []) ?? [];
  const operator = useOperatorStore((s) => s.operator);
  const [f, setF] = useState<Partial<Client>>({});
  const save = async () => {
    if (!f.name) return alert("Nome obrigatório");
    const now = Date.now();
    const client: Client = {
      name: f.name!,
      company: f.company,
      whatsapp: f.whatsapp,
      email: f.email,
      cpfCnpj: f.cpfCnpj,
      nicheId: f.nicheId,
      estimatedValue: kind === "lead" ? f.estimatedValue : undefined,
      closedValue: kind === "cliente" ? f.closedValue : undefined,
      stage: kind === "lead" ? "lead" : "cliente",
      order: now,
      history: [{ at: now, operator, action: "create" }],
      createdAt: now,
      updatedAt: now,
    };
    await db.clients.add(client);
    onClose();
  };
  return (
    <Modal title={kind === "lead" ? "Cadastrar Novo Lead" : "Cadastrar Novo Cliente"} onClose={onClose} wide>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Nome *"><input className="input-field" value={f.name ?? ""} onChange={(e) => setF({ ...f, name: e.target.value })} /></Field>
        <Field label="Empresa / Clínica"><input className="input-field" value={f.company ?? ""} onChange={(e) => setF({ ...f, company: e.target.value })} /></Field>
        <Field label="WhatsApp"><input className="input-field" value={f.whatsapp ?? ""} onChange={(e) => setF({ ...f, whatsapp: maskWhatsapp(e.target.value) })} /></Field>
        <Field label="E-mail"><input className="input-field" value={f.email ?? ""} onChange={(e) => setF({ ...f, email: e.target.value })} /></Field>
        <Field label="Nicho">
          <select className="input-field" value={f.nicheId ?? ""} onChange={(e) => setF({ ...f, nicheId: Number(e.target.value) })}>
            <option value="">Selecione…</option>
            {niches.map((n) => <option key={n.id} value={n.id}>{n.name}</option>)}
          </select>
        </Field>
        {kind === "lead" ? (
          <Field label="Valor Estimado">
            <input className="input-field" inputMode="numeric" value={f.estimatedValue ? brl(f.estimatedValue) : ""} onChange={(e) => setF({ ...f, estimatedValue: parseBRLInput(e.target.value) })} />
          </Field>
        ) : (
          <>
            <Field label="CNPJ / CPF"><input className="input-field" value={f.cpfCnpj ?? ""} onChange={(e) => setF({ ...f, cpfCnpj: maskCpfCnpj(e.target.value) })} /></Field>
            <Field label="Valor Fechado">
              <input className="input-field" inputMode="numeric" value={f.closedValue ? brl(f.closedValue) : ""} onChange={(e) => setF({ ...f, closedValue: parseBRLInput(e.target.value) })} />
            </Field>
          </>
        )}
      </div>
      <div className="mt-5 flex justify-end gap-2">
        <button className="btn-ghost" onClick={onClose}>Cancelar</button>
        <button className="btn-gold" onClick={save}>Salvar</button>
      </div>
    </Modal>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="col-span-2 sm:col-span-1">
      <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[color:var(--slate-light)]">{label}</label>
      {children}
    </div>
  );
}

function ManageColumnsModal({ onClose }: { onClose: () => void }) {
  const columns = useLiveQuery(() => db.pipelineColumns.orderBy("order").toArray(), []) ?? [];
  return (
    <Modal title="Gerenciar Colunas" onClose={onClose} wide>
      <div className="space-y-2">
        {columns.map((c) => (
          <div key={c.id} className="flex items-center gap-2 rounded-md border border-[color:var(--border-card)] bg-[color:var(--navy-deep)] p-2">
            <input type="color" value={c.color} onChange={(e) => db.pipelineColumns.update(c.id!, { color: e.target.value })} className="h-8 w-10 cursor-pointer rounded" />
            <input className="input-field" value={c.label} onChange={(e) => db.pipelineColumns.update(c.id!, { label: e.target.value })} />
            <span className="text-[10px] uppercase tracking-wider text-[color:var(--slate-light)]">#{c.order + 1}</span>
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-[color:var(--slate-light)]">Colunas do sistema não podem ser removidas para preservar a integridade do funil.</p>
      <div className="mt-4 flex justify-end"><button className="btn-gold" onClick={onClose}>Fechar</button></div>
    </Modal>
  );
}

declare module "@tanstack/react-router" {
  interface FileRoutesByPath {
    "/escopos": { id: "/escopos"; path: "/escopos"; fullPath: "/escopos" };
  }
}
