import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState, useMemo } from "react";
import { createPortal } from "react-dom";
import {
  Users,
  Search,
  Plus,
  ExternalLink,
  Copy,
  Edit3,
  UserX,
  CheckCircle2,
  AlertCircle,
  Calendar,
  DollarSign,
  Globe,
  Wrench,
  MessageSquare,
  FileText,
  X,
  Check,
  RotateCcw,
  Building2,
  ShieldCheck,
} from "lucide-react";
import { type Client, type ClientAccountData, type LifecycleStage, type StageKey } from "@/lib/db";
import { useClients, useCreateClient, useUpdateClient, usePipelineColumns } from "@/hooks/use-turso";
import { useDialogs } from "@/components/app-dialogs";
import { brl, parseBRLInput } from "@/lib/utils/currency";
import { maskWhatsapp } from "@/lib/utils/mask";

export const Route = createFileRoute("/clientes")({
  head: () => ({
    meta: [
      { title: "Clientes V3 — Gestão de Contas — SaaS Método V3" },
      { name: "description", content: "Fichas completas de clientes de fato, acessos rápidos, IDs técnicos e gestão de churn." },
      { property: "og:title", content: "Clientes V3 — Gestão de Contas" },
      { property: "og:description", content: "Central de operação para contas ativas e contratos do Método V3." },
    ],
  }),
  component: ClientesV3Page,
});

type TabFilter = "ativos" | "churn" | "todos";

function ClientesV3Page() {
  const { data: clients = [] } = useClients();
  const updateClientMut = useUpdateClient();
  const { confirm, notify } = useDialogs();

  const [tab, setTab] = useState<TabFilter>("ativos");
  const [q, setQ] = useState("");
  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  // Clientes considerados "de fato" (estágio 'cliente', ou lifecycleStage == 'recurring_customer'/'churned')
  const clientList = useMemo(() => {
    return clients.filter((c) => {
      if (c.stage === "cliente") return true;
      if (c.lifecycleStage === "recurring_customer" || c.lifecycleStage === "churned") return true;
      if (c.closedValue && c.closedValue > 0) return true;
      return false;
    });
  }, [clients]);

  const filtered = useMemo(() => {
    return clientList.filter((c) => {
      const isChurn = c.lifecycleStage === "churned" || c.stage === "proposta_recusada";
      if (tab === "ativos" && isChurn) return false;
      if (tab === "churn" && !isChurn) return false;

      const query = q.toLowerCase().trim();
      if (!query) return true;
      return (
        c.name.toLowerCase().includes(query) ||
        (c.company && c.company.toLowerCase().includes(query)) ||
        (c.email && c.email.toLowerCase().includes(query)) ||
        (c.whatsapp && c.whatsapp.includes(query)) ||
        (c.accountData?.googleAdsId && c.accountData.googleAdsId.includes(query)) ||
        (c.accountData?.metaBmId && c.accountData.metaBmId.includes(query))
      );
    }).sort((a, b) => b.updatedAt - a.updatedAt);
  }, [clientList, tab, q]);

  const activeCount = useMemo(() => clientList.filter((c) => c.lifecycleStage !== "churned" && c.stage !== "proposta_recusada").length, [clientList]);
  const churnCount = useMemo(() => clientList.filter((c) => c.lifecycleStage === "churned" || c.stage === "proposta_recusada").length, [clientList]);

  const handleCopy = (text: string | undefined, label: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    notify({ title: `${label} copiado!`, tone: "success" });
  };

  const handleChurn = async (client: Client) => {
    const ok = await confirm({
      title: `Confirmar cancelamento (Churn) de ${client.name}?`,
      description: "A conta será movida para o histórico de cancelados. Você poderá reativá-la a qualquer momento.",
      confirmLabel: "Confirmar Churn",
      tone: "danger",
    });
    if (!ok) return;

    try {
      await updateClientMut.mutateAsync({
        id: String(client.id),
        patch: { lifecycleStage: "churned", stage: "proposta_recusada" },
        newHistory: [
          {
            at: Date.now(),
            operator: "Operador",
            action: "Cliente Cancelado (Churn)",
            from: client.stage,
            to: "proposta_recusada",
          },
        ],
      });
      notify({ title: "Status do cliente alterado para Churn", tone: "danger" });
    } catch (err: any) {
      notify({ title: "Erro ao atualizar status", description: err?.message, tone: "danger" });
    }
  };

  const handleReactivate = async (client: Client) => {
    try {
      await updateClientMut.mutateAsync({
        id: String(client.id),
        patch: { lifecycleStage: "recurring_customer", stage: "cliente" },
        newHistory: [
          {
            at: Date.now(),
            operator: "Operador",
            action: "Cliente Reativado",
            from: client.stage,
            to: "cliente",
          },
        ],
      });
      notify({ title: "Cliente reativado com sucesso!", tone: "success" });
    } catch (err: any) {
      notify({ title: "Erro ao reativar cliente", description: err?.message, tone: "danger" });
    }
  };

  return (
    <div className="mx-auto max-w-[1600px] p-4 md:p-6 animate-tab-in">
      {/* HEADER DA PÁGINA */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[color:var(--border-card)] bg-[color:var(--navy-surface)] p-5">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-display text-2xl font-bold md:text-3xl">Clientes V3</h1>
            <span className="rounded-full bg-[color:var(--gold-accent)]/15 px-2.5 py-0.5 text-xs font-bold uppercase tracking-wider text-[color:var(--gold-accent)] border border-[color:var(--gold-accent)]/30">
              Clientes de Fato
            </span>
          </div>
          <p className="mt-1 text-sm text-[color:var(--slate-light)]">
            Gestão de contas operacionais ativas, acessos rápidos, parâmetros de mídia e controle de vigência.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[color:var(--slate-light)]" />
            <input
              className="input-field !pl-9 !w-64 md:!w-72"
              placeholder="Buscar por cliente, empresa ou IDs..."
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <button
            onClick={() => setIsAddModalOpen(true)}
            className="btn-gold press inline-flex items-center gap-2 text-xs font-semibold"
          >
            <Plus className="size-4" /> Novo Cliente de Fato
          </button>
        </div>
      </div>

      {/* TABS DE FILTRO */}
      <div className="mb-5 flex items-center justify-between border-b border-[color:var(--border-card)] pb-3">
        <div className="flex gap-2">
          <button
            onClick={() => setTab("ativos")}
            className={`tap rounded-lg px-4 py-2 text-xs font-bold transition ${
              tab === "ativos"
                ? "bg-[color:var(--gold-accent)] text-[#0d0d0f]"
                : "border border-[color:var(--border-card)] text-[color:var(--slate-light)] hover:text-[color:var(--text-main)]"
            }`}
          >
            Clientes Ativos ({activeCount})
          </button>
          <button
            onClick={() => setTab("churn")}
            className={`tap rounded-lg px-4 py-2 text-xs font-bold transition ${
              tab === "churn"
                ? "bg-rose-500 text-white"
                : "border border-[color:var(--border-card)] text-[color:var(--slate-light)] hover:text-[color:var(--text-main)]"
            }`}
          >
            Cancelados / Churn ({churnCount})
          </button>
          <button
            onClick={() => setTab("todos")}
            className={`tap rounded-lg px-4 py-2 text-xs font-bold transition ${
              tab === "todos"
                ? "bg-[color:var(--surface-raised)] text-[color:var(--text-main)] border border-[color:var(--border-glass)]"
                : "border border-[color:var(--border-card)] text-[color:var(--slate-light)] hover:text-[color:var(--text-main)]"
            }`}
          >
            Todos os Registros ({clientList.length})
          </button>
        </div>
      </div>

      {/* GRID DE CARDS DOS CLIENTES */}
      <div className="grid gap-5 md:grid-cols-2 lg:grid-cols-3">
        {filtered.map((c) => {
          const acc = c.accountData ?? {};
          const isChurn = c.lifecycleStage === "churned" || c.stage === "proposta_recusada";

          return (
            <div
              key={c.id}
              className={`glass-card hover-lift flex flex-col justify-between p-5 transition-all border ${
                isChurn ? "border-rose-500/30 opacity-75" : "border-[color:var(--border-card)] hover:border-[color:var(--border-glass)]"
              }`}
            >
              <div>
                {/* CABEÇALHO DO CARD */}
                <div className="flex items-start justify-between gap-3 border-b border-[color:var(--border-card)] pb-3">
                  <div className="min-w-0">
                    <h3 data-private className="truncate font-display text-lg font-bold text-[color:var(--text-main)]">
                      {c.name}
                    </h3>
                    <p data-private className="truncate text-xs text-[color:var(--slate-light)]">
                      {c.company || "Pessoa Física / Empresa sem nome"}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-1 text-[10px] font-bold uppercase tracking-wider ${
                      isChurn
                        ? "bg-rose-500/15 text-rose-400 border border-rose-500/30"
                        : "bg-emerald-500/15 text-emerald-400 border border-emerald-500/30"
                    }`}
                  >
                    {isChurn ? "Cancelado" : "Ativo"}
                  </span>
                </div>

                {/* BLOCOS DE INFORMAÇÕES ESTRUTURADAS */}
                <div className="mt-4 space-y-4 text-xs">
                  {/* 📋 CONTRATO & OBJETIVO */}
                  <div className="rounded-lg border border-[color:var(--border-card)] bg-[color:var(--navy-deep)]/60 p-3">
                    <div className="mb-2 flex items-center gap-1.5 font-display text-[10px] font-bold uppercase tracking-widest text-[color:var(--gold-accent)]">
                      <FileText className="size-3.5" /> 📋 Contrato & Objetivo
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                      <div>
                        <span className="block text-[9px] uppercase tracking-wider text-[color:var(--slate-light)]">Serviço Ativo</span>
                        <strong className="text-[color:var(--text-main)]">{acc.activeService || "—"}</strong>
                      </div>
                      <div>
                        <span className="block text-[9px] uppercase tracking-wider text-[color:var(--slate-light)]">Renovação</span>
                        <strong className="text-[color:var(--text-main)]">{acc.renewalDate || "—"}</strong>
                      </div>
                      <div className="col-span-2">
                        <span className="block text-[9px] uppercase tracking-wider text-[color:var(--slate-light)]">Objetivo Principal</span>
                        <span className="line-clamp-1 text-[color:var(--text-main)]">{acc.mainGoal || "—"}</span>
                      </div>
                      <div className="col-span-2">
                        <span className="block text-[9px] uppercase tracking-wider text-[color:var(--slate-light)]">Região de Atuação</span>
                        <span className="line-clamp-1 text-[color:var(--text-main)]">{acc.targetRegion || (c.city ? `${c.city}/${c.uf || ""}` : "—")}</span>
                      </div>
                    </div>
                  </div>

                  {/* 💰 MÍDIA & ORÇAMENTO */}
                  <div className="rounded-lg border border-[color:var(--border-card)] bg-[color:var(--navy-deep)]/60 p-3">
                    <div className="mb-2 flex items-center gap-1.5 font-display text-[10px] font-bold uppercase tracking-widest text-[color:var(--gold-accent)]">
                      <DollarSign className="size-3.5" /> 💰 Mídia & Orçamento
                    </div>
                    <div className="grid grid-cols-2 gap-2 text-[11px]">
                      <div>
                        <span className="block text-[9px] uppercase tracking-wider text-[color:var(--slate-light)]">Aporte Mensal</span>
                        <strong className="font-mono text-[color:var(--gold-accent)]">
                          {acc.monthlyInvestment ? brl(acc.monthlyInvestment) : brl(c.closedValue || c.proposalValue || 0)}
                        </strong>
                      </div>
                      <div>
                        <span className="block text-[9px] uppercase tracking-wider text-[color:var(--slate-light)]">Forma de Pagamento</span>
                        <span className="text-[color:var(--text-main)]">{acc.paymentMethod || "—"}</span>
                      </div>
                    </div>
                  </div>

                  {/* 🔗 LINKS DE ACESSO RÁPIDO */}
                  <div className="rounded-lg border border-[color:var(--border-card)] bg-[color:var(--navy-deep)]/60 p-3">
                    <div className="mb-2 flex items-center gap-1.5 font-display text-[10px] font-bold uppercase tracking-widest text-[color:var(--gold-accent)]">
                      <Globe className="size-3.5" /> 🔗 Links de Acesso Rápido
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {acc.driveFolderUrl ? (
                        <a
                          href={acc.driveFolderUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="btn-ghost inline-flex items-center gap-1 text-[10px] !py-1 !px-2 text-sky-400 border border-sky-500/30 hover:bg-sky-500/10"
                        >
                          <ExternalLink className="size-3" /> Drive
                        </a>
                      ) : (
                        <span className="text-[10px] text-[color:var(--slate-light)]">Sem Drive</span>
                      )}

                      {acc.lookerStudioUrl ? (
                        <a
                          href={acc.lookerStudioUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="btn-ghost inline-flex items-center gap-1 text-[10px] !py-1 !px-2 text-amber-400 border border-amber-500/30 hover:bg-amber-500/10"
                        >
                          <ExternalLink className="size-3" /> Looker
                        </a>
                      ) : (
                        <span className="text-[10px] text-[color:var(--slate-light)]">· Sem Looker</span>
                      )}

                      {acc.websiteUrl ? (
                        <a
                          href={acc.websiteUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="btn-ghost inline-flex items-center gap-1 text-[10px] !py-1 !px-2 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/10"
                        >
                          <ExternalLink className="size-3" /> Site/LP
                        </a>
                      ) : (
                        <span className="text-[10px] text-[color:var(--slate-light)]">· Sem Site</span>
                      )}
                    </div>
                  </div>

                  {/* 🛠️ IDENTIFICADORES TÉCNICOS (IDs) */}
                  <div className="rounded-lg border border-[color:var(--border-card)] bg-[color:var(--navy-deep)]/60 p-3">
                    <div className="mb-2 flex items-center justify-between font-display text-[10px] font-bold uppercase tracking-widest text-[color:var(--gold-accent)]">
                      <span className="inline-flex items-center gap-1.5"><Wrench className="size-3.5" /> 🛠️ Identificadores Técnicos</span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5 font-mono text-[10px]">
                      <div className="flex items-center justify-between rounded bg-[#0d0d0f]/50 p-1.5">
                        <span className="truncate text-[color:var(--slate-light)]">Google: {acc.googleAdsId || "—"}</span>
                        {acc.googleAdsId && <button onClick={() => handleCopy(acc.googleAdsId, "ID Google Ads")}><Copy className="size-3 text-[color:var(--gold-accent)]" /></button>}
                      </div>
                      <div className="flex items-center justify-between rounded bg-[#0d0d0f]/50 p-1.5">
                        <span className="truncate text-[color:var(--slate-light)]">BM Meta: {acc.metaBmId || "—"}</span>
                        {acc.metaBmId && <button onClick={() => handleCopy(acc.metaBmId, "ID BM Meta")}><Copy className="size-3 text-[color:var(--gold-accent)]" /></button>}
                      </div>
                      <div className="flex items-center justify-between rounded bg-[#0d0d0f]/50 p-1.5">
                        <span className="truncate text-[color:var(--slate-light)]">Conta Meta: {acc.metaAdAccountId || "—"}</span>
                        {acc.metaAdAccountId && <button onClick={() => handleCopy(acc.metaAdAccountId, "ID Conta Meta")}><Copy className="size-3 text-[color:var(--gold-accent)]" /></button>}
                      </div>
                      <div className="flex items-center justify-between rounded bg-[#0d0d0f]/50 p-1.5">
                        <span className="truncate text-[color:var(--slate-light)]">GTM/GA4: {acc.gtmGa4Id || "—"}</span>
                        {acc.gtmGa4Id && <button onClick={() => handleCopy(acc.gtmGa4Id, "ID GTM/GA4")}><Copy className="size-3 text-[color:var(--gold-accent)]" /></button>}
                      </div>
                    </div>
                  </div>

                  {/* 💬 CONTATO & OPERAÇÃO */}
                  <div className="rounded-lg border border-[color:var(--border-card)] bg-[color:var(--navy-deep)]/60 p-3">
                    <div className="mb-2 flex items-center gap-1.5 font-display text-[10px] font-bold uppercase tracking-widest text-[color:var(--gold-accent)]">
                      <MessageSquare className="size-3.5" /> 💬 Contato & Operação
                    </div>
                    <div className="space-y-1 text-[11px]">
                      <div>Interlocutor: <strong className="text-[color:var(--text-main)]">{acc.interlocutorName || c.name}</strong></div>
                      <div>
                        WhatsApp:{" "}
                        {c.whatsapp || acc.interlocutorWhatsapp ? (
                          <a
                            href={`https://wa.me/55${(acc.interlocutorWhatsapp || c.whatsapp || "").replace(/\D/g, "")}`}
                            target="_blank"
                            rel="noreferrer"
                            className="font-mono text-emerald-400 hover:underline"
                          >
                            {maskWhatsapp(acc.interlocutorWhatsapp || c.whatsapp || "")}
                          </a>
                        ) : (
                          " Sem número"
                        )}
                      </div>
                      <div>Responsável: <span className="text-[color:var(--slate-light)]">{acc.mediaResponsible || c.responsible || "—"}</span></div>
                    </div>
                  </div>

                  {/* 📌 NOTAS DA CONTA */}
                  {acc.accountNotes && (
                    <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-3 text-[11px]">
                      <div className="font-bold text-amber-400">📌 Notas da Conta:</div>
                      <p className="mt-1 whitespace-pre-line text-[color:var(--slate-light)]">{acc.accountNotes}</p>
                    </div>
                  )}
                </div>
              </div>

              {/* BARRA DE AÇÕES DO CARD */}
              <div className="mt-5 flex items-center justify-between border-t border-[color:var(--border-card)] pt-3">
                <button
                  onClick={() => {
                    setSelectedClient(c);
                    setIsEditModalOpen(true);
                  }}
                  className="btn-ghost inline-flex items-center gap-1.5 text-xs text-[color:var(--gold-accent)]"
                >
                  <Edit3 className="size-3.5" /> Editar Ficha Técnica
                </button>

                {isChurn ? (
                  <button
                    onClick={() => handleReactivate(c)}
                    className="btn-ghost inline-flex items-center gap-1 text-xs text-emerald-400 hover:bg-emerald-500/10"
                  >
                    <RotateCcw className="size-3.5" /> Reativar
                  </button>
                ) : (
                  <button
                    onClick={() => handleChurn(c)}
                    className="btn-ghost inline-flex items-center gap-1 text-xs text-rose-400 hover:bg-rose-500/10"
                  >
                    <UserX className="size-3.5" /> Cancelar (Churn)
                  </button>
                )}
              </div>
            </div>
          );
        })}

        {filtered.length === 0 && (
          <div className="col-span-full rounded-xl border border-dashed border-[color:var(--border-card)] p-12 text-center text-sm text-[color:var(--slate-light)]">
            Nenhum cliente de fato encontrado para o filtro selecionado.
          </div>
        )}
      </div>

      {/* MODAL DE EDIÇÃO DA FICHA TÉCNICA */}
      {isEditModalOpen && selectedClient && (
        <EditClientAccountModal
          client={selectedClient}
          onClose={() => {
            setIsEditModalOpen(false);
            setSelectedClient(null);
          }}
        />
      )}

      {/* MODAL DE CRIAÇÃO DE NOVO CLIENTE DE FATO */}
      {isAddModalOpen && (
        <AddClientAccountModal
          onClose={() => setIsAddModalOpen(false)}
        />
      )}
    </div>
  );
}

/* ============================================================
   MODAL DE EDIÇÃO COMPLETA DA FICHA TÉCNICA
   ============================================================ */

function EditClientAccountModal({ client, onClose }: { client: Client; onClose: () => void }) {
  const updateClientMut = useUpdateClient();
  const { confirm, notify } = useDialogs();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isDirty, setIsDirty] = useState(false);

  const handleCloseAttempt = async () => {
    if (isDirty) {
      const ok = await confirm({
        title: "Descartar alterações?",
        description: "Você possui informações modificadas na Ficha Técnica. Se fechar agora, as alterações serão perdidas.",
        confirmLabel: "Descartar",
        tone: "danger",
      });
      if (!ok) return;
    }
    onClose();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        void handleCloseAttempt();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isDirty]);

  const [form, setForm] = useState({
    name: client.name ?? "",
    company: client.company ?? "",
    whatsapp: client.whatsapp ?? "",
    email: client.email ?? "",
    city: client.city ?? "",
    uf: client.uf ?? "",
    activeService: client.accountData?.activeService ?? "Google",
    renewalDate: client.accountData?.renewalDate ?? "",
    mainGoal: client.accountData?.mainGoal ?? "",
    targetRegion: client.accountData?.targetRegion ?? "",
    monthlyInvestment: client.accountData?.monthlyInvestment ?? client.closedValue ?? 0,
    paymentMethod: client.accountData?.paymentMethod ?? "PIX",
    driveFolderUrl: client.accountData?.driveFolderUrl ?? "",
    lookerStudioUrl: client.accountData?.lookerStudioUrl ?? "",
    websiteUrl: client.accountData?.websiteUrl ?? "",
    googleAdsId: client.accountData?.googleAdsId ?? "",
    metaBmId: client.accountData?.metaBmId ?? "",
    metaAdAccountId: client.accountData?.metaAdAccountId ?? "",
    gtmGa4Id: client.accountData?.gtmGa4Id ?? "",
    interlocutorName: client.accountData?.interlocutorName ?? "",
    interlocutorWhatsapp: client.accountData?.interlocutorWhatsapp ?? "",
    mediaResponsible: client.accountData?.mediaResponsible ?? "",
    accountNotes: client.accountData?.accountNotes ?? "",
  });

  const updateFormState = (patch: Partial<typeof form>) => {
    setForm((prev) => ({ ...prev, ...patch }));
    setIsDirty(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!client.id || isSubmitting) return;
    setIsSubmitting(true);

    try {
      const updatedAccountData: ClientAccountData = {
        activeService: form.activeService,
        renewalDate: form.renewalDate,
        mainGoal: form.mainGoal,
        targetRegion: form.targetRegion,
        monthlyInvestment: Number(form.monthlyInvestment) || 0,
        paymentMethod: form.paymentMethod,
        driveFolderUrl: form.driveFolderUrl,
        lookerStudioUrl: form.lookerStudioUrl,
        websiteUrl: form.websiteUrl,
        googleAdsId: form.googleAdsId,
        metaBmId: form.metaBmId,
        metaAdAccountId: form.metaAdAccountId,
        gtmGa4Id: form.gtmGa4Id,
        interlocutorName: form.interlocutorName,
        interlocutorWhatsapp: form.interlocutorWhatsapp,
        mediaResponsible: form.mediaResponsible,
        accountNotes: form.accountNotes,
      };

      await updateClientMut.mutateAsync({
        id: String(client.id),
        patch: {
          name: form.name,
          company: form.company,
          whatsapp: form.whatsapp,
          email: form.email,
          city: form.city,
          uf: form.uf,
          closedValue: Number(form.monthlyInvestment) || 0,
          accountData: updatedAccountData,
        },
      });

      notify({ title: "Ficha técnica atualizada com sucesso!", tone: "success" });
      onClose();
    } catch (err: any) {
      notify({ title: "Erro ao atualizar ficha técnica", description: err?.message, tone: "danger" });
    } finally {
      setIsSubmitting(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[100] grid place-items-center overflow-y-auto bg-black/80 p-4 backdrop-blur-md animate-tab-in"
      onClick={handleCloseAttempt}
    >
      <div
        className="glass-card animate-scale-in max-h-[90vh] w-full max-w-4xl overflow-y-auto p-6 text-left"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[color:var(--border-card)] pb-3">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[color:var(--gold-accent)]">Ficha Técnica da Conta</span>
            <h3 className="font-display text-xl font-bold">{client.name} — Editar Parâmetros</h3>
          </div>
          <button onClick={handleCloseAttempt} className="btn-ghost !p-1.5"><X className="size-4" /></button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-6">
          {/* IDENTIFICAÇÃO BÁSICA */}
          <section className="space-y-3">
            <h4 className="font-display text-xs font-bold uppercase tracking-widest text-[color:var(--gold-accent)]">Identificação</h4>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
              <div>
                <label className="input-label">Nome do Cliente</label>
                <input className="input-field" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
              </div>
              <div>
                <label className="input-label">Empresa</label>
                <input className="input-field" value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} />
              </div>
              <div>
                <label className="input-label">E-mail</label>
                <input className="input-field" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </div>
            </div>
          </section>

          {/* 📋 CONTRATO & OBJETIVO */}
          <section className="space-y-3 border-t border-[color:var(--border-card)] pt-4">
            <h4 className="font-display text-xs font-bold uppercase tracking-widest text-[color:var(--gold-accent)]">📋 Contrato & Objetivo</h4>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <div>
                <label className="input-label">Serviço Ativo</label>
                <select className="input-field" value={form.activeService} onChange={(e) => setForm({ ...form, activeService: e.target.value })}>
                  <option value="Google">Google Ads</option>
                  <option value="Meta">Meta Ads</option>
                  <option value="Integrado">Google + Meta (Integrado)</option>
                </select>
              </div>
              <div>
                <label className="input-label">Data de Renovação</label>
                <input type="text" placeholder="DD/MM/AAAA" className="input-field" value={form.renewalDate} onChange={(e) => setForm({ ...form, renewalDate: e.target.value })} />
              </div>
              <div>
                <label className="input-label">Objetivo Principal</label>
                <input placeholder="Ex: Leads WhatsApp / Vendas LP" className="input-field" value={form.mainGoal} onChange={(e) => setForm({ ...form, mainGoal: e.target.value })} />
              </div>
              <div>
                <label className="input-label">Região de Atuação</label>
                <input placeholder="Cidade / Raio em km" className="input-field" value={form.targetRegion} onChange={(e) => setForm({ ...form, targetRegion: e.target.value })} />
              </div>
            </div>
          </section>

          {/* 💰 MÍDIA & ORÇAMENTO */}
          <section className="space-y-3 border-t border-[color:var(--border-card)] pt-4">
            <h4 className="font-display text-xs font-bold uppercase tracking-widest text-[color:var(--gold-accent)]">💰 Mídia & Orçamento</h4>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="input-label">Aporte Mensal (R$)</label>
                <input type="number" min={0} className="input-field" value={form.monthlyInvestment} onChange={(e) => setForm({ ...form, monthlyInvestment: Number(e.target.value) || 0 })} />
              </div>
              <div>
                <label className="input-label">Forma de Pagamento</label>
                <select className="input-field" value={form.paymentMethod} onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}>
                  <option value="PIX">PIX</option>
                  <option value="Boleto">Boleto</option>
                  <option value="Cartão">Cartão de Crédito</option>
                </select>
              </div>
            </div>
          </section>

          {/* 🔗 LINKS DE ACESSO RÁPIDO */}
          <section className="space-y-3 border-t border-[color:var(--border-card)] pt-4">
            <h4 className="font-display text-xs font-bold uppercase tracking-widest text-[color:var(--gold-accent)]">🔗 Links de Acesso Rápido</h4>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div>
                <label className="input-label">Pasta Raiz no Drive</label>
                <input type="url" placeholder="https://drive.google.com/..." className="input-field font-mono text-xs" value={form.driveFolderUrl} onChange={(e) => setForm({ ...form, driveFolderUrl: e.target.value })} />
              </div>
              <div>
                <label className="input-label">Looker Studio</label>
                <input type="url" placeholder="https://lookerstudio.google.com/..." className="input-field font-mono text-xs" value={form.lookerStudioUrl} onChange={(e) => setForm({ ...form, lookerStudioUrl: e.target.value })} />
              </div>
              <div>
                <label className="input-label">Site / Landing Page</label>
                <input type="url" placeholder="https://..." className="input-field font-mono text-xs" value={form.websiteUrl} onChange={(e) => setForm({ ...form, websiteUrl: e.target.value })} />
              </div>
            </div>
          </section>

          {/* 🛠️ IDENTIFICADORES TÉCNICOS (IDs) */}
          <section className="space-y-3 border-t border-[color:var(--border-card)] pt-4">
            <h4 className="font-display text-xs font-bold uppercase tracking-widest text-[color:var(--gold-accent)]">🛠️ Identificadores Técnicos (IDs)</h4>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <div>
                <label className="input-label">ID Google Ads</label>
                <input placeholder="000-000-0000" className="input-field font-mono text-xs" value={form.googleAdsId} onChange={(e) => setForm({ ...form, googleAdsId: e.target.value })} />
              </div>
              <div>
                <label className="input-label">ID Gerenciador Meta (BM)</label>
                <input placeholder="00000000000000" className="input-field font-mono text-xs" value={form.metaBmId} onChange={(e) => setForm({ ...form, metaBmId: e.target.value })} />
              </div>
              <div>
                <label className="input-label">ID Conta Anúncios Meta</label>
                <input placeholder="00000000000000" className="input-field font-mono text-xs" value={form.metaAdAccountId} onChange={(e) => setForm({ ...form, metaAdAccountId: e.target.value })} />
              </div>
              <div>
                <label className="input-label">ID GTM / GA4</label>
                <input placeholder="GTM-XXXXX / G-XXXXX" className="input-field font-mono text-xs" value={form.gtmGa4Id} onChange={(e) => setForm({ ...form, gtmGa4Id: e.target.value })} />
              </div>
            </div>
          </section>

          {/* 💬 CONTATO & OPERAÇÃO */}
          <section className="space-y-3 border-t border-[color:var(--border-card)] pt-4">
            <h4 className="font-display text-xs font-bold uppercase tracking-widest text-[color:var(--gold-accent)]">💬 Contato & Operação</h4>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div>
                <label className="input-label">Interlocutor do Cliente</label>
                <input placeholder="Nome do contato principal" className="input-field" value={form.interlocutorName} onChange={(e) => setForm({ ...form, interlocutorName: e.target.value })} />
              </div>
              <div>
                <label className="input-label">WhatsApp de Contato</label>
                <input placeholder="(00) 00000-0000" className="input-field" value={form.interlocutorWhatsapp} onChange={(e) => setForm({ ...form, interlocutorWhatsapp: e.target.value })} />
              </div>
              <div>
                <label className="input-label">Responsável Mídia / Atendimento</label>
                <input placeholder="Nome do gestor da conta" className="input-field" value={form.mediaResponsible} onChange={(e) => setForm({ ...form, mediaResponsible: e.target.value })} />
              </div>
            </div>
          </section>

          {/* 📌 NOTAS DA CONTA */}
          <section className="space-y-3 border-t border-[color:var(--border-card)] pt-4">
            <h4 className="font-display text-xs font-bold uppercase tracking-widest text-[color:var(--gold-accent)]">📌 Notas da Conta</h4>
            <textarea
              className="input-field h-24 resize-y"
              placeholder="Anotações pontuais ou estratégicas sobre a conta..."
              value={form.accountNotes}
              onChange={(e) => setForm({ ...form, accountNotes: e.target.value })}
            />
          </section>

          <div className="flex items-center justify-end gap-3 border-t border-[color:var(--border-card)] pt-4">
            <button type="button" className="btn-ghost text-xs" onClick={onClose}>Cancelar</button>
            <button type="submit" disabled={isSubmitting} className="btn-gold inline-flex items-center gap-1.5 text-xs font-semibold">
              <Check className="size-3.5" /> {isSubmitting ? "Salvando..." : "Salvar Ficha Técnica"}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}

/* ============================================================
   MODAL DE ADIÇÃO DIRETA DE CLIENTE DE FATO
   ============================================================ */

function AddClientAccountModal({ onClose }: { onClose: () => void }) {
  const { data: clients = [] } = useClients();
  const createClientMut = useCreateClient();
  const { confirm, notify } = useDialogs();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedLeadId, setSelectedLeadId] = useState<string>("");

  const kanbanLeads = useMemo(
    () => clients.filter((c) => c.stage !== "cliente" && c.lifecycleStage !== "churned"),
    [clients]
  );

  const [form, setForm] = useState({
    name: "",
    company: "",
    whatsapp: "",
    email: "",
    activeService: "Google + Meta",
    monthlyInvestment: 1500,
    driveFolderUrl: "",
    lookerStudioUrl: "",
    websiteUrl: "",
    accountNotes: "",
  });

  const handlePickLead = (id: string) => {
    setSelectedLeadId(id);
    const target = clients.find((c) => String(c.id) === String(id));
    if (target) {
      setForm((prev) => ({
        ...prev,
        name: target.name,
        company: target.company ?? "",
        whatsapp: target.whatsapp ?? "",
        email: target.email ?? "",
        monthlyInvestment: target.closedValue || target.proposalValue || target.estimatedValue || prev.monthlyInvestment,
      }));
    }
  };

  const isDirty = Boolean(
    form.name.trim() ||
      form.company.trim() ||
      form.whatsapp.trim() ||
      form.email.trim() ||
      form.driveFolderUrl.trim() ||
      form.lookerStudioUrl.trim() ||
      form.websiteUrl.trim() ||
      form.accountNotes.trim()
  );

  const handleCloseAttempt = async () => {
    if (isDirty) {
      const ok = await confirm({
        title: "Descartar cadastro?",
        description: "Você possui informações inseridas. Se fechar agora, o cadastro não será salvo.",
        confirmLabel: "Descartar",
        tone: "danger",
      });
      if (!ok) return;
    }
    onClose();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        void handleCloseAttempt();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [isDirty]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || isSubmitting) return;
    setIsSubmitting(true);

    try {
      const accountData: ClientAccountData = {
        activeService: form.activeService,
        monthlyInvestment: Number(form.monthlyInvestment) || 0,
        driveFolderUrl: form.driveFolderUrl,
        lookerStudioUrl: form.lookerStudioUrl,
        websiteUrl: form.websiteUrl,
        accountNotes: form.accountNotes,
      };

      await createClientMut.mutateAsync({
        name: form.name,
        company: form.company || undefined,
        whatsapp: form.whatsapp || undefined,
        email: form.email || undefined,
        stage: "cliente",
        lifecycleStage: "recurring_customer",
        closedValue: Number(form.monthlyInvestment) || 0,
        accountData,
        order: 0,
        history: [
          {
            at: Date.now(),
            operator: "Operador",
            action: selectedLeadId ? "Lead promovido a Cliente de Fato em Clientes V3" : "Cliente de Fato Cadastrado Diretamente",
            to: "cliente",
          },
        ],
        createdAt: Date.now(),
        updatedAt: Date.now(),
      });

      notify({ title: "Cliente de fato cadastrado com sucesso!", tone: "success" });
      onClose();
    } catch (err: any) {
      notify({ title: "Erro ao cadastrar cliente", description: err?.message, tone: "danger" });
    } finally {
      setIsSubmitting(false);
    }
  };

  return createPortal(
    <div className="fixed inset-0 z-[100] grid place-items-center overflow-y-auto bg-black/80 p-4 backdrop-blur-md animate-tab-in" onClick={handleCloseAttempt}>
      <div className="glass-card animate-scale-in max-h-[90vh] w-full max-w-2xl overflow-y-auto p-6 text-left" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-[color:var(--border-card)] pb-3">
          <div>
            <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[color:var(--gold-accent)]">Novo Registro</span>
            <h3 className="font-display text-xl font-bold">Cadastrar Cliente de Fato</h3>
          </div>
          <button onClick={handleCloseAttempt} className="btn-ghost !p-1.5"><X className="size-4" /></button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          {/* SELETOR DE VÍNCULO COM LEAD */}
          <div className="rounded-lg border border-[color:var(--border-card)] bg-[color:var(--navy-deep)]/60 p-3">
            <label className="input-label">Vincular a Lead existente do Kanban (Opcional)</label>
            <select
              className="input-field"
              value={selectedLeadId}
              onChange={(e) => handlePickLead(e.target.value)}
            >
              <option value="">Nenhum (Cadastro 100% novo)</option>
              {kanbanLeads.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name} {l.company ? `(${l.company})` : ""} — Estágio: {l.stage}
                </option>
              ))}
            </select>
            <p className="mt-1 text-[10px] text-[color:var(--slate-light)]">
              Ao selecionar um lead, Nome, Empresa, WhatsApp, E-mail e Valores serão carregados automaticamente.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="input-label">Nome do Cliente *</label>
              <input className="input-field" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            </div>
            <div>
              <label className="input-label">Empresa</label>
              <input className="input-field" value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="input-label">WhatsApp</label>
              <input className="input-field" value={form.whatsapp} onChange={(e) => setForm({ ...form, whatsapp: maskWhatsapp(e.target.value) })} />
            </div>
            <div>
              <label className="input-label">E-mail</label>
              <input className="input-field" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="input-label">Serviço Ativo</label>
              <select className="input-field" value={form.activeService} onChange={(e) => setForm({ ...form, activeService: e.target.value })}>
                <option value="Google">Google Ads</option>
                <option value="Meta">Meta Ads</option>
                <option value="Integrado">Google + Meta (Integrado)</option>
              </select>
            </div>
            <div>
              <label className="input-label">Aporte Mensal (R$)</label>
              <input type="number" min={0} className="input-field" value={form.monthlyInvestment} onChange={(e) => setForm({ ...form, monthlyInvestment: Number(e.target.value) || 0 })} />
            </div>
          </div>

          <div>
            <label className="input-label">Link da Pasta no Drive</label>
            <input type="url" placeholder="https://drive.google.com/..." className="input-field font-mono text-xs" value={form.driveFolderUrl} onChange={(e) => setForm({ ...form, driveFolderUrl: e.target.value })} />
          </div>

          <div>
            <label className="input-label">Notas da Conta</label>
            <textarea className="input-field h-20 resize-y" placeholder="Anotações estratégicas iniciais..." value={form.accountNotes} onChange={(e) => setForm({ ...form, accountNotes: e.target.value })} />
          </div>

          <div className="flex items-center justify-end gap-3 border-t border-[color:var(--border-card)] pt-4">
            <button type="button" className="btn-ghost text-xs" onClick={onClose}>Cancelar</button>
            <button type="submit" disabled={isSubmitting} className="btn-gold inline-flex items-center gap-1.5 text-xs font-semibold">
              <Check className="size-3.5" /> {isSubmitting ? "Cadastrando..." : "Cadastrar Cliente"}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
