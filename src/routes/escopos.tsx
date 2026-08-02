import { createFileRoute } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { useMemo, useState } from "react";
import { Printer, RotateCcw, Settings2, FileText, User2, Calendar, ShieldCheck, ClipboardList, Layers, Plus, Trash2, Star, X, Check, RefreshCw, ArrowUp, ArrowDown, Copy, Code2, Upload, Eraser } from "lucide-react";
import { z } from "zod";
import { db, ensureSeed, DEFAULT_PLANOS_V3, type PlanoComercial, type PlanoVariant } from "@/lib/db";
import { useDialogs } from "@/components/app-dialogs";
import { createPortal } from "react-dom";
import { useEffect } from "react";
import { brl } from "@/lib/utils/currency";

export const Route = createFileRoute("/escopos")({
  validateSearch: (s) => z.object({ clientId: z.number().optional() }).parse(s),
  head: () => ({
    meta: [
      { title: "Propostas V3 — Gerador de Escopos Corporativos" },
      { name: "description", content: "Engenharia de Vendas, Tabela Oficial de Planos V3 e Mesa de Viabilidade Matemática." },
      { property: "og:title", content: "Propostas V3 — SaaS Método V3" },
      { property: "og:description", content: "Tabela oficial de planos e mesa de viabilidade matemática do Método V3." },
    ],
  }),
  component: PropostasV3Page,
});

/* ============================================================
   TABELA OFICIAL DE PLANOS V3
   ============================================================ */

type PlanoV3 = PlanoComercial;

const NIVEIS_ACESSO = ["Restrito / Corporativo", "Confidencial", "Público"] as const;
const STATUS_DOC = ["Tabela Oficial V3", "Proposta em Análise", "Versão Preliminar"] as const;

const DEFAULT_CODE = "PLANO 01";

/** Remove scripts/handlers inline de um HTML colado/importado antes de renderizar. */
function sanitizeHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<iframe[\s\S]*?<\/iframe>/gi, "")
    .replace(/\son\w+\s*=\s*"[^"]*"/gi, "")
    .replace(/\son\w+\s*=\s*'[^']*'/gi, "")
    .replace(/javascript:/gi, "");
}

/** Substitui os tokens {{campo}} do HTML personalizado pelos dados do plano/cliente. */
function applyTokens(
  html: string,
  ctx: { plano: PlanoComercial; cliente: string; data: string; nivel: string; status: string }
): string {
  const { plano: p } = ctx;
  const map: Record<string, string> = {
    cliente: ctx.cliente || "—",
    data: ctx.data,
    nivel: ctx.nivel,
    status: ctx.status,
    codigo: p.code,
    nome: p.name,
    subtitulo: p.subtitle,
    tagline: p.tagline,
    plataforma: p.variant,
    multi: p.multi ? "Sim" : "Não",
    mensalidade: brl(p.price),
    setup: brl(p.setup),
    assessoria: brl(p.assessoria),
    verbaGoogle: brl(p.combustivelGoogle),
    verbaMeta: brl(p.combustivelMeta),
    verbaTotal: brl(p.combustivelGoogle + p.combustivelMeta),
  };
  return html.replace(/\{\{\s*(\w+)\s*\}\}/g, (m, k: string) => (k in map ? map[k] : m));
}

export const HTML_TOKENS = [
  "cliente", "data", "nivel", "status", "codigo", "nome", "subtitulo", "tagline",
  "plataforma", "multi", "mensalidade", "setup", "assessoria", "verbaGoogle", "verbaMeta", "verbaTotal",
];

/* ============================================================
   PÁGINA
   ============================================================ */

function PropostasV3Page() {
  const { clientId } = Route.useSearch();
  const clients = useLiveQuery(() => db.clients.toArray(), []) ?? [];
  const preSelected = useLiveQuery(async () => (clientId ? await db.clients.get(clientId) : undefined), [clientId]);

  const [selectedClientId, setSelectedClientId] = useState<number | "">(clientId ?? "");
  const [companyName, setCompanyName] = useState("");
  const [dataEmissao, setDataEmissao] = useState<string>(new Date().toISOString().slice(0, 10));
  const [nivelAcesso, setNivelAcesso] = useState<string>(NIVEIS_ACESSO[0]);
  const [statusDoc, setStatusDoc] = useState<string>(STATUS_DOC[0]);
  const [planoCode, setPlanoCode] = useState<string>("");
  const [managing, setManaging] = useState(false);

  useEffect(() => { ensureSeed(); }, []);
  const planos = useLiveQuery(() => db.planosComerciais.orderBy("order").toArray(), []) ?? [];

  useEffect(() => {
    if (!planos.length) return;
    if (planos.some((p) => p.code === planoCode)) return;
    setPlanoCode((planos.find((p) => p.isDefault) ?? planos.find((p) => p.code === DEFAULT_CODE) ?? planos[0]).code);
  }, [planos, planoCode]);

  const plano = useMemo(() => planos.find((p) => p.code === planoCode) ?? planos[0], [planos, planoCode]);
  const client = selectedClientId ? clients.find((c) => c.id === selectedClientId) : preSelected;
  const clientDisplay = companyName.trim() || client?.company || client?.name || "";

  const restoreDefaults = () => {
    setCompanyName("");
    setDataEmissao(new Date().toISOString().slice(0, 10));
    setNivelAcesso(NIVEIS_ACESSO[0]);
    setStatusDoc(STATUS_DOC[0]);
    setPlanoCode((planos.find((p) => p.isDefault) ?? planos[0])?.code ?? DEFAULT_CODE);
  };

  return (
    <div className="animate-tab-in mx-auto max-w-[1600px] p-4 md:p-6">
      {/* ============ HERO / HEADER ============ */}
      <div className="no-print mb-5 rounded-xl border border-[color:var(--border-card)] bg-[color:var(--navy-surface)] p-5 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-bold md:text-3xl">Propostas V3</h1>
            <p className="mt-1 text-sm text-[color:var(--slate-light)]">
              Engenharia de Vendas, Tabela Oficial de Planos V3 e Mesa de Viabilidade Matemática.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={restoreDefaults} className="btn-ghost press inline-flex items-center gap-2">
              <RotateCcw className="size-4" /> Restaurar Padrões
            </button>
            <button onClick={() => window.print()} className="btn-gold press inline-flex items-center gap-2">
              <Printer className="size-4" /> Gerar PDF Corporativo (A4)
            </button>
          </div>
        </div>
      </div>

      {/* ============ 2-COLUMN LAYOUT ============ */}
      <div className="grid gap-5 lg:grid-cols-[minmax(340px,420px)_1fr]">
        {/* ----- LEFT: FORM ----- */}
        <div className="no-print space-y-5">
          {/* 1. Dados do Cliente / Emissão */}
          <section className="rounded-xl border border-[color:var(--border-card)] bg-[color:var(--navy-surface)] p-5">
            <SectionTitle number="1" label="Dados do Cliente / Emissão" />

            <Field icon={User2} label="Lead/Cliente">
              <select
                className="input-field"
                value={selectedClientId}
                onChange={(e) => setSelectedClientId(e.target.value ? Number(e.target.value) : "")}
              >
                <option value="">Selecione um Lead/Cliente</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}{c.company ? ` — ${c.company}` : ""}</option>
                ))}
              </select>
            </Field>

            <Field icon={FileText} label="Nome do Cliente / Empresa no Documento">
              <input
                type="text"
                className="input-field"
                placeholder="Ex: Grupo Empresarial Silva & Cia"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
              />
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <Field icon={Calendar} label="Data Emissão">
                <input type="date" className="input-field" value={dataEmissao} onChange={(e) => setDataEmissao(e.target.value)} />
              </Field>
              <Field icon={ShieldCheck} label="Nível Acesso">
                <select className="input-field" value={nivelAcesso} onChange={(e) => setNivelAcesso(e.target.value)}>
                  {NIVEIS_ACESSO.map((n) => <option key={n}>{n}</option>)}
                </select>
              </Field>
            </div>

            <Field icon={ClipboardList} label="Status do Documento">
              <select className="input-field" value={statusDoc} onChange={(e) => setStatusDoc(e.target.value)}>
                {STATUS_DOC.map((s) => <option key={s}>{s}</option>)}
              </select>
            </Field>
          </section>

          {/* 2. Seleção do Plano Comercial */}
          <section className="rounded-xl border border-[color:var(--border-card)] bg-[color:var(--navy-surface)] p-5">
            <div className="mb-4 flex items-center justify-between">
              <SectionTitle number="2" label="Seleção do Plano Comercial" inline />
              <button onClick={() => setManaging(true)} className="btn-ghost press inline-flex items-center gap-1.5 text-xs">
                <Settings2 className="size-3.5" /> Gerenciar Planos
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 stagger-children">
              {planos.map((p) => {
                const active = p.code === planoCode;
                return (
                  <button
                    key={p.code}
                    type="button"
                    onClick={() => setPlanoCode(p.code)}
                    className={`hover-lift press group text-left rounded-lg border p-3 transition-all ${
                      active
                        ? "border-[color:var(--gold-accent)] bg-[color:var(--navy-deep)] shadow-[0_0_0_1px_var(--gold-accent)_inset,var(--shadow-gold)]"
                        : "border-[color:var(--border-card)] bg-[color:var(--navy-deep)]/40 hover:border-[color:var(--border-glass)]"
                    }`}
                  >
                    <div className={`inline-block rounded-md border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-widest ${
                      active
                        ? "border-[color:var(--gold-accent)] text-[color:var(--gold-accent)]"
                        : "border-[color:var(--border-card)] text-[color:var(--slate-light)]"
                    }`}>{p.code}</div>
                    {p.isDefault && <span className="ml-1.5 align-middle text-[9px] font-bold uppercase tracking-widest text-[color:var(--gold-accent)]">Padrão</span>}
                    <div className="mt-2 font-display text-[13px] font-bold leading-snug text-[color:var(--text-main)]">
                      {p.name} — {p.subtitle}
                    </div>
                    <div className="mt-1 text-[10px] text-[color:var(--slate-light)]">{p.tagline}</div>
                    <div className="mt-3 flex items-baseline gap-1">
                      <span className={`font-display text-base font-bold ${active ? "text-[color:var(--gold-accent)]" : "text-[color:var(--text-main)]"}`}>{brl(p.price)}</span>
                      <span className="text-[10px] text-[color:var(--slate-light)]">/mês</span>
                    </div>
                  </button>
                );
              })}
              {planos.length === 0 && (
                <p className="col-span-2 rounded-lg border border-dashed border-[color:var(--border-card)] p-5 text-center text-xs text-[color:var(--slate-light)]">
                  Nenhum plano cadastrado. Abra “Gerenciar Planos” para criar ou restaurar a tabela oficial V3.
                </p>
              )}
            </div>
          </section>
        </div>

        {/* ----- RIGHT: A4 PREVIEW ----- */}
        <div className="min-w-0">
          {/* Bar de status */}
          <div className="no-print mb-3 flex items-center justify-between rounded-lg border border-[color:var(--success)]/40 bg-[color:var(--success)]/10 px-4 py-2.5 text-xs">
            <span className="inline-flex items-center gap-2 font-semibold text-[color:var(--success)]">
              <FileText className="size-4" /> Preview — Pronto para Impressão
            </span>
            <span className="text-[color:var(--slate-light)]">
              Pressione <kbd className="rounded border border-[color:var(--border-card)] bg-[color:var(--navy-deep)] px-1.5 py-0.5 font-mono text-[10px]">Ctrl + P</kbd> para exportar em PDF.
            </span>
          </div>

          {/* Wrapper com scroll horizontal para preservar o A4 sem cortar */}
          <div className="a4-scroll overflow-x-auto">
            {plano ? (
              plano.useCustomHtml && plano.customHtml?.trim() ? (
                <div
                  className="a4-page a4-corporate animate-fade-in"
                  dangerouslySetInnerHTML={{
                    __html: sanitizeHtml(
                      applyTokens(plano.customHtml, {
                        plano,
                        cliente: clientDisplay,
                        data: new Date(dataEmissao + "T00:00:00").toLocaleDateString("pt-BR"),
                        nivel: nivelAcesso,
                        status: statusDoc,
                      })
                    ),
                  }}
                />
              ) : (
              <div className="a4-page a4-corporate animate-fade-in">
                <A4Header plano={plano} nivelAcesso={nivelAcesso} dataEmissao={dataEmissao} statusDoc={statusDoc} />
                <A4PlanBanner plano={plano} clientDisplay={clientDisplay} />
                <A4Deliverables plano={plano} />
                <A4InvestmentTable plano={plano} />
                <A4Insight />
                <A4Footer />
              </div>
              )
            ) : (
              <div className="rounded-xl border border-dashed border-[color:var(--border-card)] p-10 text-center text-sm text-[color:var(--slate-light)]">
                Selecione ou cadastre um plano comercial para gerar o documento.
              </div>
            )}
          </div>
        </div>
      </div>

      {managing && <ManagePlansModal onClose={() => setManaging(false)} />}
    </div>
  );
}

/* ============================================================
   GERENCIAR PLANOS
   ============================================================ */

const VARIANTS: { value: PlanoVariant; label: string }[] = [
  { value: "google", label: "Google Ads" },
  { value: "meta", label: "Meta Ads" },
  { value: "absoluto", label: "Google + Meta" },
];

function ManagePlansModal({ onClose }: { onClose: () => void }) {
  const { confirm, notify } = useDialogs();
  const planos = useLiveQuery(() => db.planosComerciais.orderBy("order").toArray(), []) ?? [];
  const [editingId, setEditingId] = useState<number | null>(null);
  const [draft, setDraft] = useState<PlanoComercial | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [onClose]);

  const startEdit = (p: PlanoComercial) => { setEditingId(p.id!); setDraft({ ...p }); };

  const saveDraft = async () => {
    if (!draft?.id) return;
    if (!draft.code.trim() || !draft.name.trim()) {
      notify({ title: "Preencha código e nome do plano", tone: "danger" });
      return;
    }
    await db.planosComerciais.update(draft.id, { ...draft });
    setEditingId(null);
    setDraft(null);
    notify({ title: "Plano atualizado", description: draft.code, tone: "success" });
  };

  const addPlan = async () => {
    const order = planos.length ? Math.max(...planos.map((p) => p.order)) + 1 : 0;
    const id = await db.planosComerciais.add({
      code: `PLANO ${String(order + 1).padStart(2, "0")}`,
      name: "Novo Plano V3",
      subtitle: "Unidade Individual",
      variant: "absoluto",
      multi: false,
      tagline: "Google + Meta",
      price: 0,
      setup: 0,
      assessoria: 0,
      combustivelGoogle: 0,
      combustivelMeta: 0,
      order,
      isDefault: false,
    } as PlanoComercial);
    const created = await db.planosComerciais.get(id as number);
    if (created) startEdit(created);
  };

  const duplicatePlan = async (p: PlanoComercial) => {
    const order = planos.length ? Math.max(...planos.map((x) => x.order)) + 1 : 0;
    const { id: _omit, ...rest } = p;
    const id = await db.planosComerciais.add({
      ...rest,
      code: `${p.code} CÓPIA`,
      order,
      isDefault: false,
    } as PlanoComercial);
    const created = await db.planosComerciais.get(id as number);
    if (created) startEdit(created);
    notify({ title: "Plano duplicado", description: p.code, tone: "success" });
  };

  const movePlan = async (p: PlanoComercial, dir: -1 | 1) => {
    const idx = planos.findIndex((x) => x.id === p.id);
    const target = planos[idx + dir];
    if (!target) return;
    await db.transaction("rw", db.planosComerciais, async () => {
      await db.planosComerciais.update(p.id!, { order: target.order });
      await db.planosComerciais.update(target.id!, { order: p.order });
    });
  };

  const importHtmlFile = async (file: File) => {
    if (!draft) return;
    const text = await file.text();
    setDraft({ ...draft, customHtml: text, htmlFileName: file.name, useCustomHtml: true });
    notify({ title: "HTML importado", description: file.name, tone: "success" });
  };



  const removePlan = async (p: PlanoComercial) => {
    const ok = await confirm({
      title: `Excluir o plano “${p.code}”?`,
      description: `${p.name} — ${p.subtitle} deixará de aparecer na seleção de propostas.`,
      confirmLabel: "Excluir plano",
      tone: "danger",
    });
    if (!ok) return;
    await db.planosComerciais.delete(p.id!);
    if (editingId === p.id) { setEditingId(null); setDraft(null); }
    notify({ title: "Plano excluído", description: p.code, tone: "success" });
  };

  const setDefault = async (p: PlanoComercial) => {
    await db.transaction("rw", db.planosComerciais, async () => {
      const all = await db.planosComerciais.toArray();
      await Promise.all(all.filter((x) => x.isDefault && x.id !== p.id).map((x) => db.planosComerciais.update(x.id!, { isDefault: false })));
      await db.planosComerciais.update(p.id!, { isDefault: true });
    });
    notify({ title: "Plano padrão definido", description: p.code, tone: "gold" });
  };

  const restoreTable = async () => {
    const ok = await confirm({
      title: "Restaurar a Tabela Oficial V3?",
      description: "Todos os planos personalizados serão substituídos pelos 6 planos oficiais.",
      confirmLabel: "Restaurar tabela",
      tone: "danger",
    });
    if (!ok) return;
    await db.transaction("rw", db.planosComerciais, async () => {
      await db.planosComerciais.clear();
      await db.planosComerciais.bulkAdd(DEFAULT_PLANOS_V3 as PlanoComercial[]);
    });
    setEditingId(null);
    setDraft(null);
    notify({ title: "Tabela Oficial V3 restaurada", tone: "success" });
  };

  if (typeof document === "undefined") return null;

  return createPortal(
    <div className="animate-tab-in fixed inset-0 z-[95] grid min-h-dvh place-items-center overflow-y-auto bg-[color:var(--modal-backdrop)] p-3 backdrop-blur-sm sm:p-4" onClick={onClose}>
      <div className="glass-card animate-scale-in flex max-h-[calc(100dvh-2rem)] w-full max-w-4xl flex-col overflow-hidden" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Gerenciar planos comerciais">
        <div className="flex items-center justify-between gap-3 border-b border-[color:var(--border-card)] px-5 py-3">
          <div className="min-w-0">
            <h3 className="font-display text-base font-bold">Gerenciar Planos Comerciais</h3>
            <p className="truncate text-[11px] text-[color:var(--slate-light)]">Edite valores, defina o plano padrão ou restaure a Tabela Oficial V3.</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button className="btn-ghost inline-flex items-center gap-1.5 text-xs" onClick={restoreTable}><RefreshCw className="size-3.5" /> Restaurar tabela</button>
            <button className="btn-gold inline-flex items-center gap-1.5 text-xs" onClick={addPlan}><Plus className="size-3.5" /> Novo plano</button>
            <button className="grid size-8 place-items-center rounded-md border border-[color:var(--border-card)] text-[color:var(--slate-light)] transition hover:text-[color:var(--text-main)]" onClick={onClose} aria-label="Fechar"><X className="size-4" /></button>
          </div>
        </div>

        <div className="space-y-2 overflow-y-auto p-5">
          {planos.map((p) => {
            const isEditing = editingId === p.id && draft;
            return (
              <div key={p.id} className="rounded-lg border border-[color:var(--border-card)] bg-[color:var(--navy-deep)] p-3">
                {!isEditing ? (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="rounded border border-[color:var(--border-card)] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-widest text-[color:var(--slate-light)]">{p.code}</span>
                        {p.isDefault && <span className="text-[9px] font-bold uppercase tracking-widest text-[color:var(--gold-accent)]">Padrão</span>}
                        {p.customHtml?.trim() && (
                          <span className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-widest ${p.useCustomHtml ? "border-[color:var(--success)]/50 text-[color:var(--success)]" : "border-[color:var(--border-card)] text-[color:var(--slate-light)]"}`}>
                            <Code2 className="size-3" /> HTML{p.useCustomHtml ? " ativo" : ""}
                          </span>
                        )}
                      </div>
                      <div className="mt-1 truncate text-sm font-semibold">{p.name} — {p.subtitle}</div>
                      <div className="mt-0.5 text-[11px] text-[color:var(--slate-light)]">
                        {brl(p.price)}/mês · Setup {brl(p.setup)} · Assessoria {brl(p.assessoria)} · Verba {brl(p.combustivelGoogle + p.combustivelMeta)}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <div className="mr-1 flex flex-col gap-0.5">
                        <button onClick={() => movePlan(p, -1)} disabled={p.id === planos[0]?.id} aria-label="Mover para cima" className="grid size-4 place-items-center rounded border border-[color:var(--border-card)] text-[color:var(--slate-light)] transition hover:text-[color:var(--gold-accent)] disabled:opacity-30">
                          <ArrowUp className="size-3" />
                        </button>
                        <button onClick={() => movePlan(p, 1)} disabled={p.id === planos[planos.length - 1]?.id} aria-label="Mover para baixo" className="grid size-4 place-items-center rounded border border-[color:var(--border-card)] text-[color:var(--slate-light)] transition hover:text-[color:var(--gold-accent)] disabled:opacity-30">
                          <ArrowDown className="size-3" />
                        </button>
                      </div>
                      <button onClick={() => setDefault(p)} aria-pressed={!!p.isDefault} aria-label="Definir como padrão" className={`grid size-8 place-items-center rounded-md border transition ${p.isDefault ? "border-[color:var(--gold-accent)] bg-[color:var(--gold-accent)]/15 text-[color:var(--gold-accent)]" : "border-[color:var(--border-card)] text-[color:var(--slate-light)] hover:text-[color:var(--gold-accent)]"}`}>
                        <Star className={`size-3.5 ${p.isDefault ? "fill-current" : ""}`} />
                      </button>
                      <button onClick={() => duplicatePlan(p)} aria-label="Duplicar plano" className="grid size-8 place-items-center rounded-md border border-[color:var(--border-card)] text-[color:var(--slate-light)] transition hover:text-[color:var(--text-main)]">
                        <Copy className="size-3.5" />
                      </button>
                      <button onClick={() => startEdit(p)} className="btn-ghost text-xs">Editar</button>
                      <button onClick={() => removePlan(p)} aria-label="Excluir plano" className="grid size-8 place-items-center rounded-md border border-[color:var(--danger)]/40 bg-[color:var(--danger)]/10 text-[color:var(--danger)] transition hover:bg-[color:var(--danger)]/20">
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>

                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="grid gap-2 sm:grid-cols-3">
                      <PlanField label="Código"><input className="input-field" value={draft!.code} onChange={(e) => setDraft({ ...draft!, code: e.target.value })} /></PlanField>
                      <PlanField label="Nome"><input className="input-field" value={draft!.name} onChange={(e) => setDraft({ ...draft!, name: e.target.value })} /></PlanField>
                      <PlanField label="Subtítulo"><input className="input-field" value={draft!.subtitle} onChange={(e) => setDraft({ ...draft!, subtitle: e.target.value })} /></PlanField>
                      <PlanField label="Plataforma">
                        <select className="input-field" value={draft!.variant} onChange={(e) => setDraft({ ...draft!, variant: e.target.value as PlanoVariant })}>
                          {VARIANTS.map((v) => <option key={v.value} value={v.value}>{v.label}</option>)}
                        </select>
                      </PlanField>
                      <PlanField label="Tagline"><input className="input-field" value={draft!.tagline} onChange={(e) => setDraft({ ...draft!, tagline: e.target.value })} /></PlanField>
                      <PlanField label="Mensalidade (R$)"><input type="number" className="input-field" value={draft!.price} onChange={(e) => setDraft({ ...draft!, price: Number(e.target.value) })} /></PlanField>
                      <PlanField label="Setup (R$)"><input type="number" className="input-field" value={draft!.setup} onChange={(e) => setDraft({ ...draft!, setup: Number(e.target.value) })} /></PlanField>
                      <PlanField label="Assessoria (R$)"><input type="number" className="input-field" value={draft!.assessoria} onChange={(e) => setDraft({ ...draft!, assessoria: Number(e.target.value) })} /></PlanField>
                      <PlanField label="Verba Google (R$)"><input type="number" className="input-field" value={draft!.combustivelGoogle} onChange={(e) => setDraft({ ...draft!, combustivelGoogle: Number(e.target.value) })} /></PlanField>
                      <PlanField label="Verba Meta (R$)"><input type="number" className="input-field" value={draft!.combustivelMeta} onChange={(e) => setDraft({ ...draft!, combustivelMeta: Number(e.target.value) })} /></PlanField>
                    </div>
                    <label className="flex items-center gap-2 text-xs">
                      <input type="checkbox" className="size-4 accent-[color:var(--gold-accent)]" checked={!!draft!.multi} onChange={(e) => setDraft({ ...draft!, multi: e.target.checked })} />
                      Multiunidade (matriz + unidade)
                    </label>

                    {/* ---- Documento HTML personalizado ---- */}
                    <div className="rounded-lg border border-[color:var(--border-card)] bg-[color:var(--navy-surface)] p-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="inline-flex items-center gap-1.5 font-display text-[11px] font-bold uppercase tracking-widest text-[color:var(--gold-accent)]">
                          <Code2 className="size-3.5" /> Documento HTML personalizado
                        </div>
                        <div className="flex items-center gap-2">
                          <label className="btn-ghost inline-flex cursor-pointer items-center gap-1.5 text-xs">
                            <Upload className="size-3.5" /> Anexar .html
                            <input
                              type="file"
                              accept=".html,.htm,text/html"
                              className="hidden"
                              onChange={(e) => { const f = e.target.files?.[0]; if (f) importHtmlFile(f); e.target.value = ""; }}
                            />
                          </label>
                          <button
                            className="btn-ghost inline-flex items-center gap-1.5 text-xs"
                            onClick={() => setDraft({ ...draft!, customHtml: "", htmlFileName: "", useCustomHtml: false })}
                          >
                            <Eraser className="size-3.5" /> Limpar
                          </button>
                        </div>
                      </div>

                      <textarea
                        className="input-field mt-2 h-40 resize-y font-mono text-[11px] leading-relaxed"
                        spellCheck={false}
                        placeholder={'Cole aqui o HTML da proposta. Ex.: <h1>{{nome}}</h1><p>Cliente: {{cliente}} — {{mensalidade}}/mês</p>'}
                        value={draft!.customHtml ?? ""}
                        onChange={(e) => setDraft({ ...draft!, customHtml: e.target.value })}
                      />

                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                        <label className="flex items-center gap-2 text-xs">
                          <input
                            type="checkbox"
                            className="size-4 accent-[color:var(--gold-accent)]"
                            checked={!!draft!.useCustomHtml}
                            disabled={!draft!.customHtml?.trim()}
                            onChange={(e) => setDraft({ ...draft!, useCustomHtml: e.target.checked })}
                          />
                          Usar este HTML no preview A4 / PDF
                        </label>
                        {draft!.htmlFileName && (
                          <span className="text-[10px] text-[color:var(--slate-light)]">Arquivo: {draft!.htmlFileName}</span>
                        )}
                      </div>

                      <p className="mt-2 text-[10px] leading-relaxed text-[color:var(--slate-light)]">
                        Tokens disponíveis: {HTML_TOKENS.map((t) => `{{${t}}}`).join(" · ")}. Scripts e iframes são removidos por segurança.
                      </p>
                    </div>

                    <div className="flex justify-end gap-2">
                      <button className="btn-ghost text-xs" onClick={() => { setEditingId(null); setDraft(null); }}>Cancelar</button>
                      <button className="btn-gold inline-flex items-center gap-1.5 text-xs" onClick={saveDraft}><Check className="size-3.5" /> Salvar plano</button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
          {planos.length === 0 && (
            <p className="rounded-lg border border-dashed border-[color:var(--border-card)] p-8 text-center text-sm text-[color:var(--slate-light)]">Nenhum plano cadastrado.</p>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

function PlanField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="mb-1 block text-[10px] font-bold uppercase tracking-widest text-[color:var(--slate-light)]">{label}</label>
      {children}
    </div>
  );
}

/* ============================================================
   COMPONENTES DO FORMULÁRIO
   ============================================================ */

function SectionTitle({ number, label, inline }: { number: string; label: string; inline?: boolean }) {
  return (
    <div className={inline ? "" : "mb-4"}>
      <div className="font-display text-[11px] font-bold uppercase tracking-[0.18em] text-[color:var(--gold-accent)]">
        {number}. {label}
      </div>
    </div>
  );
}

function Field({ icon: Icon, label, children }: { icon: any; label: string; children: React.ReactNode }) {
  return (
    <div className="mb-3">
      <label className="mb-1 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-[color:var(--slate-light)]">
        <Icon className="size-3" /> {label}
      </label>
      {children}
    </div>
  );
}

/* ============================================================
   BLOCOS DO A4 (DOCUMENTO CORPORATIVO)
   ============================================================ */

function A4Header({ plano, nivelAcesso, dataEmissao, statusDoc }: { plano: PlanoV3; nivelAcesso: string; dataEmissao: string; statusDoc: string }) {
  const dt = new Date(dataEmissao + "T00:00:00").toLocaleDateString("pt-BR");
  return (
    <header className="flex items-start justify-between gap-4 border-b border-[#0f172a]/15 pb-3">
      <div>
        <h1 className="font-display text-[22px] font-black leading-tight text-[#0f172a]">ESCOPO TÉCNICO ESTRUTURAL</h1>
        <div className="mt-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#475569]">
          Planejamento Tático de Engenharia de Tráfego
        </div>
      </div>
      <div className="text-right text-[10px] leading-relaxed text-[#475569]">
        <div>Nível de Acesso: <strong className="text-[#0f172a]">{nivelAcesso}</strong></div>
        <div>Data de Emissão: <strong className="text-[#0f172a]">{dt}</strong></div>
        <div>Status do Documento: <strong className="text-[#0f172a]">{statusDoc}</strong></div>
        <div>Referência: <strong className="text-[#0f172a]">{plano.code}</strong></div>
      </div>
    </header>
  );
}

function A4PlanBanner({ plano, clientDisplay }: { plano: PlanoV3; clientDisplay: string }) {
  return (
    <section className="mt-4">
      <h2 className="font-display text-[15px] font-black uppercase tracking-wide text-[#0f172a]">
        {plano.name.replace("V3 ", "V3 ").toUpperCase()} — {plano.subtitle.toUpperCase()}
      </h2>
      {clientDisplay && (
        <div className="mt-1 text-[11px] text-[#475569]">
          Cliente: <strong className="text-[#0f172a]">{clientDisplay}</strong>
        </div>
      )}
      <p className="mt-2 text-[11px] leading-relaxed text-[#0f172a]">
        <strong>Foco Estratégico:</strong> {focoEstrategico(plano)}
      </p>
    </section>
  );
}

function focoEstrategico(p: PlanoV3): string {
  if (p.variant === "google") return "Dominar estrategicamente a presença digital da empresa, capturando clientes com intenção real de compra no Google no momento exato da decisão, através de campanhas de Rede de Pesquisa, Performance Max e Display.";
  if (p.variant === "meta") return "Dominar estrategicamente a presença da empresa no Instagram e Facebook, despertando o desejo de consumo através de conteúdo pago, remarketing e campanhas de conversão altamente segmentadas.";
  return "Dominar estrategicamente a presença digital da empresa, capturando clientes com intenção real de compra no Google e despertando o desejo de consumo através do Instagram e Facebook.";
}

function A4Deliverables({ plano }: { plano: PlanoV3 }) {
  const hasGoogle = plano.variant !== "meta";
  const hasMeta = plano.variant !== "google";
  return (
    <section className="mt-4">
      <SectionBar label="Detalhamento das Linhas de Entrega" />
      <div className="mt-2 space-y-2 text-[11px] leading-relaxed text-[#0f172a]">
        <Line title="Engenharia de Tráfego:">
          Planejamento, configuração, calibração e gestão contínua integrada
          {hasGoogle && hasMeta ? " dos dois maiores ecossistemas de aquisição de clientes do ambiente digital (Google Ads + Meta Ads)."
            : hasGoogle ? " do ecossistema Google Ads (Rede de Pesquisa, Performance Max e Display)."
            : " do ecossistema Meta Ads (Instagram, Facebook, Stories, Reels e Rede de Audiência)."}
        </Line>
        <Line title="Cerca Eletrônica:">
          Campanhas de presença contínua e reengajamento estratégico entre plataformas. Potenciais clientes que acessarem sua página serão impactados repetidamente por meio de remarketing inteligente{hasMeta ? " no Instagram e Facebook" : ""}{hasGoogle ? ", enquanto usuários que interagirem nas redes sociais permanecerão sendo impactados na Rede de Display do Google." : "."}
        </Line>
        <Line title="Blindagem Comercial:">
          Auditoria contínua e negativação estratégica de termos irrelevantes no Google, combinadas com segmentação geográfica e comportamental no Meta, reduzindo desperdícios e concentrando o investimento em públicos com maior potencial comercial.
        </Line>
        <Line title="Infraestrutura Técnica:">
          Otimização estratégica do Google Perfil de Empresa para fortalecimento da presença local e posicionamento de destaque no Google Mapas. Implantação ou reestruturação de uma Landing Page Comercial V3, preparada para conversão, rastreamento preciso e coleta de métricas comerciais. Auditoria técnica, saneamento dos ativos digitais e reestruturação completa do ecossistema comercial da Meta (Fanpage, Gerenciador de Negócios, Instagram, WhatsApp Business) e estrutura técnica de contingência. Propriedade Vitalícia: executamos toda a criação e configuração técnica em custos extras de mão de obra. As taxas de registro e hospedagem são faturadas diretamente em nome da sua empresa, garantindo que todo o ecossistema digital permaneça sob sua propriedade exclusiva.
        </Line>
        <Line title="Combustível Operacional:">
          Distribuição Recomendada: investimento operacional recomendado de <strong>{brl(plano.combustivelGoogle + plano.combustivelMeta)}</strong> por mês
          {hasGoogle && hasMeta ? <>, sendo <strong>{brl(plano.combustivelGoogle)}</strong> destinados ao Google Ads e <strong>{brl(plano.combustivelMeta)}</strong> ao Meta Ads.</>
            : hasGoogle ? <> destinados integralmente ao Google Ads.</> : <> destinados integralmente ao Meta Ads.</>}
          {" "}Pagamento Direto: pago por você diretamente às plataformas via PIX, boleto ou cartão. Nenhum centavo do investimento em anúncios passa por nossas mãos. Gestão do Fluxo de Caixa: possibilidade de abastecer o investimento em anúncios em até duas etapas mensais, preservando o fluxo de caixa da empresa.
        </Line>
      </div>
    </section>
  );
}

function Line({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <p><strong className="text-[#0f172a]">{title}</strong> <span className="text-[#0f172a]/85">{children}</span></p>
  );
}

function SectionBar({ label }: { label: string }) {
  return (
    <div className="border-b border-[#c5a880] pb-1 font-display text-[12px] font-black uppercase tracking-[0.15em] text-[#0f172a]">
      {label}
    </div>
  );
}

function A4InvestmentTable({ plano }: { plano: PlanoV3 }) {
  const combustivelTotal = plano.combustivelGoogle + plano.combustivelMeta;
  const detalheCombustivel =
    plano.variant === "absoluto"
      ? `Direto p/ Plataformas (${brl(plano.combustivelGoogle)} Google / ${brl(plano.combustivelMeta)} Meta)`
      : plano.variant === "google"
        ? `Direto p/ Google Ads (${brl(plano.combustivelGoogle)})`
        : `Direto p/ Meta Ads (${brl(plano.combustivelMeta)})`;

  const rows = [
    { item: "Infraestrutura Estrutural (Setup Inicial)", freq: "Taxa Única", det: "Configuração Completa de Ativos e LP", valor: plano.setup },
    { item: "Assessoria de Gestão e Engenharia V3", freq: "Mensal", det: plano.multi ? "Até 10 Peças / Cerca Eletrônica (5 por plataforma)" : "Até 6 Peças / Cerca Eletrônica (3 por plataforma)", valor: plano.assessoria },
    { item: "Combustível Operacional Mínimo Sugerido", freq: "Mensal", det: detalheCombustivel, valor: combustivelTotal },
    { item: "Mesa Corrente Mínima (Assessoria + Verba Mínima)", freq: "Recorrente", det: "Tráfego Ativo Integrado", valor: plano.price },
  ];

  return (
    <section className="mt-5">
      <SectionBar label="Mesa de Investimento & Precificação Oficial" />
      <table className="mt-2 w-full text-[11px]">
        <thead>
          <tr className="border-b border-[#0f172a]/20 text-left text-[#475569]">
            <th className="py-1.5 font-semibold">Item / Serviço</th>
            <th className="py-1.5 font-semibold">Frequência</th>
            <th className="py-1.5 font-semibold">Detalhamento</th>
            <th className="py-1.5 text-right font-semibold">Valor</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.item} className="border-b border-[#0f172a]/10">
              <td className="py-2 pr-2 text-[#0f172a]">{r.item}</td>
              <td className="py-2 pr-2 text-[#475569]">{r.freq}</td>
              <td className="py-2 pr-2 text-[#0f172a]/85">{r.det}</td>
              <td className="py-2 text-right font-bold text-[#0f172a] whitespace-nowrap">{brl(r.valor)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function A4Insight() {
  return (
    <section className="mt-4 rounded-md border border-[#c5a880]/40 bg-[#c5a880]/10 p-3 text-[10.5px] italic leading-relaxed text-[#0f172a]">
      <Layers className="mr-1 inline size-3 text-[#a17a4a]" />
      <strong className="not-italic">Percepção de Negócio:</strong> com apenas <span className="mx-1 inline-block min-w-[36px] border-b border-[#0f172a]/40">&nbsp;&nbsp;&nbsp;</span> novos clientes fechados através do Método V3, todo o ecossistema comercial se paga integralmente. A partir da venda número <span className="mx-1 inline-block min-w-[36px] border-b border-[#0f172a]/40">&nbsp;&nbsp;&nbsp;</span> + 1, todo o faturamento restante se torna lucro líquido puro no seu caixa.
    </section>
  );
}

function A4Footer() {
  return (
    <footer className="mt-6 flex items-center justify-between border-t border-[#0f172a]/15 pt-2 text-[9px] uppercase tracking-widest text-[#475569]">
      <span>Engenharia de Vendas Método V3 — Todos os direitos reservados.</span>
      <span>Documento Gerado Oficialmente via SaaS CRM</span>
    </footer>
  );
}
