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
  ClipboardList,
  History,
  Send,
  CalendarClock,
} from "lucide-react";
import { type Client, type ClientAccountData, type LifecycleStage, type StageKey } from "@/lib/db";
import { useClients, useCreateClient, useUpdateClient, usePipelineColumns } from "@/hooks/use-turso";
import { useDialogs } from "@/components/app-dialogs";
import { brl, parseBRLInput } from "@/lib/utils/currency";
import { maskWhatsapp } from "@/lib/utils/mask";
import { computeActivation, type ActivationSummary } from "@/lib/activation";
import { ClientTimeline } from "@/components/client-timeline";
import { formatBRDateTime } from "@/lib/date-utils";
import { WhatsAppModal } from "@/components/whatsapp-modal";
import { NpsModal } from "@/components/nps-modal";
import {
  getClientWhatsapp,
  WHATSAPP_TEMPLATES,
  renewalDueText,
  formatMeetingText,
} from "@/lib/whatsapp";
import { buildCalendarLink, parseMeetingItem, type NormalizedMeeting } from "@/lib/meeting-utils";

export const Route = createFileRoute("/clientes")({
  validateSearch: (search: Record<string, unknown>) => ({
    q: typeof search.q === "string" ? search.q : "",
  }),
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
  const { q: searchQ } = Route.useSearch();

  const [tab, setTab] = useState<TabFilter>("ativos");
  // Inicializa a busca com o parâmetro `?q=` (usado pelo painel de risco do dashboard).
  const [q, setQ] = useState(searchQ);

  useEffect(() => {
    if (searchQ !== undefined) {
      setQ(searchQ);
    }
  }, [searchQ]);

  const [selectedClient, setSelectedClient] = useState<Client | null>(null);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [npsClient, setNpsClient] = useState<Client | null>(null);
  const [whatsappClient, setWhatsappClient] = useState<Client | null>(null);
  const [whatsappMeeting, setWhatsappMeeting] = useState<NormalizedMeeting | null>(null);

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

  /** Grava campos do account_data preservando o objeto completo (o updateClient
   *  substitui o JSON inteiro quando não há patch de reunião — merge explícito). */
  const saveAccountData = async (client: Client, patch: Partial<ClientAccountData>, history?: { action: string; operator: string }) => {
    await updateClientMut.mutateAsync({
      id: String(client.id!),
      patch: {
        accountData: { ...(client.accountData ?? {}), ...patch },
      },
      ...(history ? { newHistory: [{ at: Date.now(), operator: history.operator, action: history.action }] } : {}),
    });
  };

  /** Conclui a ativação manual quando o checklist atinge 8/8. */
  const handleCompleteActivation = async (client: Client) => {
    const ok = await confirm({
      title: `Concluir ativação de ${client.name}?`,
      description: "Todos os 8 itens do checklist estão preenchidos. A conta será marcada como ativada.",
      confirmLabel: "Concluir ativação",
      tone: "gold",
    });
    if (!ok) return;
    try {
      await saveAccountData(client, { activatedAt: Date.now() }, { action: "Ativação concluída", operator: "Operador" });
      notify({ title: "Conta ativada com sucesso!", tone: "success" });
    } catch (err: any) {
      notify({ title: "Erro ao ativar conta", description: err?.message, tone: "danger" });
    }
  };

  const handleOpenWhatsApp = (client: Client, meeting?: NormalizedMeeting) => {
    if (meeting) setWhatsappMeeting(meeting);
    setWhatsappClient(client);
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
        {filtered.map((c) => (
          <ClientCardItem
            key={c.id}
            client={c}
            onEdit={(client) => {
              setSelectedClient(client);
              setIsEditModalOpen(true);
            }}
            onCopy={handleCopy}
            onChurn={handleChurn}
            onReactivate={handleReactivate}
            onOpenWhatsApp={handleOpenWhatsApp}
            onOpenNps={setNpsClient}
            onCompleteActivation={handleCompleteActivation}
          />
        ))}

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

      {/* MODAL DE NPS */}
      {npsClient && (
        <NpsModal
          client={npsClient}
          onClose={() => setNpsClient(null)}
          onSave={async (score, comment) => {
            await saveAccountData(
              npsClient,
              { nps: { score, comment, at: Date.now() } },
              { action: `NPS registrado: ${score}`, operator: "Operador" }
            );
          }}
        />
      )}

      {/* MODAL DE WHATSAPP */}
      {(whatsappClient || whatsappMeeting) && (
        <WhatsAppModal
          client={whatsappClient ?? (clients.find((cl) => cl.id === whatsappMeeting?.clientId) ?? null)}
          meeting={whatsappMeeting ?? undefined}
          defaultTemplate={whatsappMeeting ? "remarcacao" : "convite_r1"}
          onClose={() => {
            setWhatsappClient(null);
            setWhatsappMeeting(null);
          }}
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
                <input className="input-field" value={form.name} onChange={(e) => updateFormState({ name: e.target.value })} required />
              </div>
              <div>
                <label className="input-label">Empresa</label>
                <input className="input-field" value={form.company} onChange={(e) => updateFormState({ company: e.target.value })} />
              </div>
              <div>
                <label className="input-label">E-mail</label>
                <input className="input-field" value={form.email} onChange={(e) => updateFormState({ email: e.target.value })} />
              </div>
            </div>
          </section>

          {/* 📋 CONTRATO & OBJETIVO */}
          <section className="space-y-3 border-t border-[color:var(--border-card)] pt-4">
            <h4 className="font-display text-xs font-bold uppercase tracking-widest text-[color:var(--gold-accent)]">📋 Contrato & Objetivo</h4>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <div>
                <label className="input-label">Serviço Ativo</label>
                <select className="input-field" value={form.activeService} onChange={(e) => updateFormState({ activeService: e.target.value })}>
                  <option value="Google">Google Ads</option>
                  <option value="Meta">Meta Ads</option>
                  <option value="Integrado">Google + Meta (Integrado)</option>
                </select>
              </div>
              <div>
                <label className="input-label">Data de Renovação</label>
                <input type="text" placeholder="DD/MM/AAAA" className="input-field" value={form.renewalDate} onChange={(e) => updateFormState({ renewalDate: e.target.value })} />
              </div>
              <div>
                <label className="input-label">Objetivo Principal</label>
                <input placeholder="Ex: Leads WhatsApp / Vendas LP" className="input-field" value={form.mainGoal} onChange={(e) => updateFormState({ mainGoal: e.target.value })} />
              </div>
              <div>
                <label className="input-label">Região de Atuação</label>
                <input placeholder="Cidade / Raio em km" className="input-field" value={form.targetRegion} onChange={(e) => updateFormState({ targetRegion: e.target.value })} />
              </div>
            </div>
          </section>

          {/* 💰 MÍDIA & ORÇAMENTO */}
          <section className="space-y-3 border-t border-[color:var(--border-card)] pt-4">
            <h4 className="font-display text-xs font-bold uppercase tracking-widest text-[color:var(--gold-accent)]">💰 Mídia & Orçamento</h4>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="input-label">Aporte Mensal (R$)</label>
                <input type="number" min={0} className="input-field" value={form.monthlyInvestment} onChange={(e) => updateFormState({ monthlyInvestment: Number(e.target.value) || 0 })} />
              </div>
              <div>
                <label className="input-label">Forma de Pagamento</label>
                <select className="input-field" value={form.paymentMethod} onChange={(e) => updateFormState({ paymentMethod: e.target.value })}>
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
                <input type="url" placeholder="https://drive.google.com/..." className="input-field font-mono text-xs" value={form.driveFolderUrl} onChange={(e) => updateFormState({ driveFolderUrl: e.target.value })} />
              </div>
              <div>
                <label className="input-label">Looker Studio</label>
                <input type="url" placeholder="https://lookerstudio.google.com/..." className="input-field font-mono text-xs" value={form.lookerStudioUrl} onChange={(e) => updateFormState({ lookerStudioUrl: e.target.value })} />
              </div>
              <div>
                <label className="input-label">Site / Landing Page</label>
                <input type="url" placeholder="https://..." className="input-field font-mono text-xs" value={form.websiteUrl} onChange={(e) => updateFormState({ websiteUrl: e.target.value })} />
              </div>
            </div>
          </section>

          {/* 🛠️ IDENTIFICADORES TÉCNICOS (IDs) */}
          <section className="space-y-3 border-t border-[color:var(--border-card)] pt-4">
            <h4 className="font-display text-xs font-bold uppercase tracking-widest text-[color:var(--gold-accent)]">🛠️ Identificadores Técnicos (IDs)</h4>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <div>
                <label className="input-label">ID Google Ads</label>
                <input placeholder="000-000-0000" className="input-field font-mono text-xs" value={form.googleAdsId} onChange={(e) => updateFormState({ googleAdsId: e.target.value })} />
              </div>
              <div>
                <label className="input-label">ID Gerenciador Meta (BM)</label>
                <input placeholder="00000000000000" className="input-field font-mono text-xs" value={form.metaBmId} onChange={(e) => updateFormState({ metaBmId: e.target.value })} />
              </div>
              <div>
                <label className="input-label">ID Conta Anúncios Meta</label>
                <input placeholder="00000000000000" className="input-field font-mono text-xs" value={form.metaAdAccountId} onChange={(e) => updateFormState({ metaAdAccountId: e.target.value })} />
              </div>
              <div>
                <label className="input-label">ID GTM / GA4</label>
                <input placeholder="GTM-XXXXX / G-XXXXX" className="input-field font-mono text-xs" value={form.gtmGa4Id} onChange={(e) => updateFormState({ gtmGa4Id: e.target.value })} />
              </div>
            </div>
          </section>

          {/* 💬 CONTATO & OPERAÇÃO */}
          <section className="space-y-3 border-t border-[color:var(--border-card)] pt-4">
            <h4 className="font-display text-xs font-bold uppercase tracking-widest text-[color:var(--gold-accent)]">💬 Contato & Operação</h4>
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
              <div>
                <label className="input-label">Interlocutor do Cliente</label>
                <input placeholder="Nome do contato principal" className="input-field" value={form.interlocutorName} onChange={(e) => updateFormState({ interlocutorName: e.target.value })} />
              </div>
              <div>
                <label className="input-label">WhatsApp de Contato</label>
                <input placeholder="(00) 00000-0000" className="input-field" value={form.interlocutorWhatsapp} onChange={(e) => updateFormState({ interlocutorWhatsapp: e.target.value })} />
              </div>
              <div>
                <label className="input-label">Responsável Mídia / Atendimento</label>
                <input placeholder="Nome do gestor da conta" className="input-field" value={form.mediaResponsible} onChange={(e) => updateFormState({ mediaResponsible: e.target.value })} />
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
              onChange={(e) => updateFormState({ accountNotes: e.target.value })}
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

function ClientCardItem({
  client: c,
  onEdit,
  onCopy,
  onChurn,
  onReactivate,
  onOpenWhatsApp,
  onOpenNps,
  onCompleteActivation,
}: {
  client: Client;
  onEdit: (client: Client) => void;
  onCopy: (text: string | undefined, label: string) => void;
  onChurn: (client: Client) => void;
  onReactivate: (client: Client) => void;
  onOpenWhatsApp: (client: Client, meeting?: NormalizedMeeting) => void;
  onOpenNps: (client: Client) => void;
  onCompleteActivation: (client: Client) => void;
}) {
  const [activeTab, setActiveTab] = useState<"geral" | "ids" | "contato" | "historico">("geral");
  const acc = c.accountData ?? {};
  const isChurn = c.lifecycleStage === "churned" || c.stage === "proposta_recusada";
  const whatsappNumber = acc.interlocutorWhatsapp || c.whatsapp || "";
  const activation: ActivationSummary = useMemo(() => computeActivation(acc), [acc]);
  const isActivated = Boolean(acc.activatedAt);
  const hasNps = Boolean(acc.nps?.score !== undefined);

  // Reuniões normalizadas para os botões de WhatsApp/Calendário
  const meetings: NormalizedMeeting[] = useMemo(() => {
    const list: NormalizedMeeting[] = [];
    const m1 = parseMeetingItem(String(c.id), c.name, c.company, getClientWhatsapp(c), "reuniao1Date", "Diagnóstico (R1)", c.reuniao1Date);
    if (m1) list.push(m1);
    const m2 = parseMeetingItem(String(c.id), c.name, c.company, getClientWhatsapp(c), "reuniao2Date", "Proposta (R2)", c.reuniao2Date || c.accountData?.reuniao2Date);
    if (m2) list.push(m2);
    return list;
  }, [c]);

  return (
    <div
      className={`glass-card hover-lift flex h-[480px] flex-col justify-between p-5 transition-all border ${
        isChurn
          ? "border-rose-500/30 opacity-75"
          : "border-[color:var(--border-card)] hover:border-[color:var(--border-glass)]"
      }`}
    >
      <div className="flex flex-col min-h-0 flex-1">
        {/* CABEÇALHO DO CARD */}
        <div className="flex items-start justify-between gap-3 border-b border-[color:var(--border-card)] pb-3 shrink-0">
          <div className="min-w-0">
            <h3 data-private className="truncate font-display text-base font-bold text-[color:var(--text-main)]">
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

        {/* CHIP DE ATIVAÇÃO */}
        <div className="mt-2.5 flex flex-wrap items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => onOpenNps(c)}
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider transition ${
              hasNps
                ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-400"
                : "border-[color:var(--border-card)] bg-[color:var(--navy-deep)] text-[color:var(--slate-light)] hover:border-[color:var(--border-glass)]"
            }`}
            title={hasNps ? `NPS ${acc.nps?.score}/10` : "Registrar NPS"}
          >
            <CheckCircle2 className="size-3" />
            {hasNps ? `NPS ${acc.nps?.score}/10` : "NPS pendente"}
          </button>

          <button
            type="button"
            onClick={() => onOpenWhatsApp(c)}
            className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-emerald-400 transition hover:bg-emerald-500/20"
            title="Enviar mensagem no WhatsApp"
          >
            <Send className="size-3" /> WhatsApp
          </button>

          <button
            type="button"
            onClick={() => onCompleteActivation(c)}
            disabled={!activation.complete || isActivated}
            className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider transition ${
              isActivated
                ? "border-emerald-500/30 bg-emerald-500/15 text-emerald-400"
                : activation.complete
                  ? "border-[color:var(--gold-accent)] bg-[color:var(--gold-accent)]/10 text-[color:var(--gold-accent)] hover:bg-[color:var(--gold-accent)]/20"
                  : "border-[color:var(--border-card)] bg-[color:var(--navy-deep)] text-[color:var(--slate-light)] hover:border-[color:var(--border-glass)]"
            }`}
            title={isActivated ? `Ativada em ${formatBRDateTime(acc.activatedAt ?? 0)}` : `Ativação ${activation.done}/${activation.total}${activation.complete ? " — clique para concluir" : ""}`}
          >
            <ClipboardList className="size-3" />
            {isActivated ? "Ativada" : `Ativação ${activation.done}/${activation.total}`}
          </button>
        </div>

        {/* BARRA DE ATALHOS RÁPIDOS (SEMPRE VISÍVEL - ACESSO EM 1 CLIQUE) */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-1.5 rounded-lg border border-[color:var(--border-card)] bg-[color:var(--navy-deep)]/80 p-2 shrink-0">
          <div className="flex flex-wrap items-center gap-1.5">
            {acc.driveFolderUrl ? (
              <a
                href={acc.driveFolderUrl}
                target="_blank"
                rel="noreferrer"
                className="btn-ghost inline-flex items-center gap-1 text-[10px] !py-1 !px-2 text-sky-400 border border-sky-500/30 hover:bg-sky-500/10"
                title="Abrir pasta no Drive"
              >
                <ExternalLink className="size-3" /> Drive
              </a>
            ) : (
              <span className="text-[10px] text-[color:var(--slate-light)] px-1">Sem Drive</span>
            )}

            {acc.lookerStudioUrl ? (
              <a
                href={acc.lookerStudioUrl}
                target="_blank"
                rel="noreferrer"
                className="btn-ghost inline-flex items-center gap-1 text-[10px] !py-1 !px-2 text-amber-400 border border-amber-500/30 hover:bg-amber-500/10"
                title="Abrir Dashboard no Looker"
              >
                <ExternalLink className="size-3" /> Looker
              </a>
            ) : null}

            {acc.websiteUrl ? (
              <a
                href={acc.websiteUrl}
                target="_blank"
                rel="noreferrer"
                className="btn-ghost inline-flex items-center gap-1 text-[10px] !py-1 !px-2 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/10"
                title="Abrir Website/LP"
              >
                <ExternalLink className="size-3" /> Site/LP
              </a>
            ) : null}
          </div>

          {whatsappNumber && (
            <button
              type="button"
              onClick={() => onOpenWhatsApp(c)}
              className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-400 hover:underline bg-emerald-500/10 px-2 py-1 rounded border border-emerald-500/20"
            >
              <MessageSquare className="size-3" />
              {maskWhatsapp(whatsappNumber)}
            </button>
          )}
        </div>

        {/* NAVEGAÇÃO INTERNA DO CARD (SUB-TAB FILTER) */}
        <div className="mt-3 flex items-center justify-around border-b border-[color:var(--border-card)] pb-1 shrink-0 text-[11px]">
          <button
            type="button"
            onClick={() => setActiveTab("geral")}
            className={`px-2 py-1 font-semibold transition border-b-2 ${
              activeTab === "geral"
                ? "border-[color:var(--gold-accent)] text-[color:var(--gold-accent)]"
                : "border-transparent text-[color:var(--slate-light)] hover:text-[color:var(--text-main)]"
            }`}
          >
            Geral & Mídia
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("ids")}
            className={`px-2 py-1 font-semibold transition border-b-2 ${
              activeTab === "ids"
                ? "border-[color:var(--gold-accent)] text-[color:var(--gold-accent)]"
                : "border-transparent text-[color:var(--slate-light)] hover:text-[color:var(--text-main)]"
            }`}
          >
            IDs Técnicos
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("contato")}
            className={`px-2 py-1 font-semibold transition border-b-2 ${
              activeTab === "contato"
                ? "border-[color:var(--gold-accent)] text-[color:var(--gold-accent)]"
                : "border-transparent text-[color:var(--slate-light)] hover:text-[color:var(--text-main)]"
            }`}
          >
            Contato & Notas
          </button>
          <button
            type="button"
            onClick={() => setActiveTab("historico")}
            className={`px-2 py-1 font-semibold transition border-b-2 ${
              activeTab === "historico"
                ? "border-[color:var(--gold-accent)] text-[color:var(--gold-accent)]"
                : "border-transparent text-[color:var(--slate-light)] hover:text-[color:var(--text-main)]"
            }`}
          >
            <History className="mr-1 inline size-3 align-[-2px]" />
            Histórico
          </button>
        </div>

        {/* CONTEÚDO DA ABA SELECIONADA */}
        <div className="mt-3 flex-1 overflow-y-auto space-y-3 pr-1 text-xs custom-scrollbar">
          {activeTab === "geral" && (
            <>
              {/* 📋 CONTRATO & OBJETIVO */}
              <div className="rounded-lg border border-[color:var(--border-card)] bg-[color:var(--navy-deep)]/60 p-3">
                <div className="mb-2 flex items-center gap-1.5 font-display text-[10px] font-bold uppercase tracking-widest text-[color:var(--gold-accent)]">
                  <FileText className="size-3.5" /> Contrato & Objetivo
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
                    <span className="line-clamp-2 text-[color:var(--text-main)]">{acc.mainGoal || "—"}</span>
                  </div>
                  <div className="col-span-2">
                    <span className="block text-[9px] uppercase tracking-wider text-[color:var(--slate-light)]">Região</span>
                    <span className="line-clamp-1 text-[color:var(--text-main)]">{acc.targetRegion || (c.city ? `${c.city}/${c.uf || ""}` : "—")}</span>
                  </div>
                </div>
              </div>

              {/* 💰 MÍDIA & ORÇAMENTO */}
              <div className="rounded-lg border border-[color:var(--border-card)] bg-[color:var(--navy-deep)]/60 p-3">
                <div className="mb-2 flex items-center gap-1.5 font-display text-[10px] font-bold uppercase tracking-widest text-[color:var(--gold-accent)]">
                  <DollarSign className="size-3.5" /> Mídia & Orçamento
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
            </>
          )}

          {activeTab === "ids" && (
            <div className="rounded-lg border border-[color:var(--border-card)] bg-[color:var(--navy-deep)]/60 p-3">
              <div className="mb-2.5 flex items-center justify-between font-display text-[10px] font-bold uppercase tracking-widest text-[color:var(--gold-accent)]">
                <span className="inline-flex items-center gap-1.5"><Wrench className="size-3.5" /> Identificadores Técnicos</span>
              </div>
              <div className="space-y-2 font-mono text-[10px]">
                <div className="flex items-center justify-between rounded bg-[#0d0d0f]/50 p-2">
                  <span className="truncate text-[color:var(--slate-light)]">Google Ads: <strong className="text-[color:var(--text-main)]">{acc.googleAdsId || "—"}</strong></span>
                  {acc.googleAdsId && <button onClick={() => onCopy(acc.googleAdsId, "ID Google Ads")} className="p-1 hover:text-[color:var(--gold-accent)]"><Copy className="size-3" /></button>}
                </div>
                <div className="flex items-center justify-between rounded bg-[#0d0d0f]/50 p-2">
                  <span className="truncate text-[color:var(--slate-light)]">BM Meta: <strong className="text-[color:var(--text-main)]">{acc.metaBmId || "—"}</strong></span>
                  {acc.metaBmId && <button onClick={() => onCopy(acc.metaBmId, "ID BM Meta")} className="p-1 hover:text-[color:var(--gold-accent)]"><Copy className="size-3" /></button>}
                </div>
                <div className="flex items-center justify-between rounded bg-[#0d0d0f]/50 p-2">
                  <span className="truncate text-[color:var(--slate-light)]">Conta Meta: <strong className="text-[color:var(--text-main)]">{acc.metaAdAccountId || "—"}</strong></span>
                  {acc.metaAdAccountId && <button onClick={() => onCopy(acc.metaAdAccountId, "ID Conta Meta")} className="p-1 hover:text-[color:var(--gold-accent)]"><Copy className="size-3" /></button>}
                </div>
                <div className="flex items-center justify-between rounded bg-[#0d0d0f]/50 p-2">
                  <span className="truncate text-[color:var(--slate-light)]">GTM/GA4: <strong className="text-[color:var(--text-main)]">{acc.gtmGa4Id || "—"}</strong></span>
                  {acc.gtmGa4Id && <button onClick={() => onCopy(acc.gtmGa4Id, "ID GTM/GA4")} className="p-1 hover:text-[color:var(--gold-accent)]"><Copy className="size-3" /></button>}
                </div>
              </div>
            </div>
          )}

          {activeTab === "contato" && (
            <>
              <div className="rounded-lg border border-[color:var(--border-card)] bg-[color:var(--navy-deep)]/60 p-3">
                <div className="mb-2 flex items-center gap-1.5 font-display text-[10px] font-bold uppercase tracking-widest text-[color:var(--gold-accent)]">
                  <MessageSquare className="size-3.5" /> Contato & Operação
                </div>
                <div className="space-y-1.5 text-[11px]">
                  <div>Interlocutor: <strong className="text-[color:var(--text-main)]">{acc.interlocutorName || c.name}</strong></div>
                  <div>
                    WhatsApp:{" "}
                    {whatsappNumber ? (
                      <button
                        type="button"
                        onClick={() => onOpenWhatsApp(c)}
                        className="font-mono text-emerald-400 hover:underline"
                      >
                        {maskWhatsapp(whatsappNumber)}
                      </button>
                    ) : (
                      " Sem número"
                    )}
                  </div>
                  <div>Responsável: <span className="text-[color:var(--slate-light)]">{acc.mediaResponsible || c.responsible || "—"}</span></div>
                </div>
              </div>

              {acc.accountNotes ? (
                <div className="rounded-lg border border-amber-500/20 bg-amber-500/5 p-3 text-[11px]">
                  <div className="font-bold text-amber-400">📌 Notas da Conta:</div>
                  <p className="mt-1 whitespace-pre-line text-[color:var(--slate-light)]">{acc.accountNotes}</p>
                </div>
              ) : (
                <div className="rounded-lg border border-dashed border-[color:var(--border-card)] p-3 text-center text-[10px] text-[color:var(--slate-light)]">
                  Nenhuma nota registrada.
                </div>
              )}
            </>
          )}

          {activeTab === "historico" && (
            <div className="rounded-lg border border-[color:var(--border-card)] bg-[color:var(--navy-deep)]/60 p-3">
              <ClientTimeline history={c.history ?? []} />
            </div>
          )}
        </div>
      </div>

      {/* REUNIÕES & AÇÕES RÁPIDAS */}
      {meetings.length > 0 && (
        <div className="mt-3 space-y-1.5 shrink-0">
          {meetings.map((m) => (
            <div key={m.clientId + m.field} className="flex items-center justify-between rounded-lg border border-[color:var(--border-card)] bg-[color:var(--navy-deep)]/60 px-2 py-1.5 text-[10px]">
              <span className="inline-flex items-center gap-1 text-[color:var(--slate-light)]">
                <CalendarClock className="size-3 text-[color:var(--gold-accent)]" />
                {m.typeLabel}: {m.formattedDate}
              </span>
              <span className="flex items-center gap-1">
                <a
                  href={buildCalendarLink({ title: `${m.typeLabel} — ${c.name}`, start: m.dateObj, durationMin: 60, details: `Reunião de ${m.typeLabel} com ${c.company ?? c.name}.` })}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 rounded border border-sky-500/30 bg-sky-500/10 px-1.5 py-0.5 font-bold text-sky-400 transition hover:bg-sky-500/20"
                  title="Adicionar ao Google Calendar"
                >
                  <Calendar className="size-3" /> Agenda
                </a>
                <button
                  type="button"
                  onClick={() => onOpenWhatsApp(c, m)}
                  className="inline-flex items-center gap-1 rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 font-bold text-emerald-400 transition hover:bg-emerald-500/20"
                  title="Enviar convite/remarcação no WhatsApp"
                >
                  <Send className="size-3" /> WhatsApp
                </button>
              </span>
            </div>
          ))}
        </div>
      )}

      {/* BARRA DE AÇÕES DO CARD */}
      <div className="mt-4 flex items-center justify-between border-t border-[color:var(--border-card)] pt-3 shrink-0">
        <button
          onClick={() => onEdit(c)}
          className="btn-ghost inline-flex items-center gap-1.5 text-xs text-[color:var(--gold-accent)]"
        >
          <Edit3 className="size-3.5" /> Editar Ficha
        </button>

        {isChurn ? (
          <button
            onClick={() => onReactivate(c)}
            className="btn-ghost inline-flex items-center gap-1 text-xs text-emerald-400 hover:bg-emerald-500/10"
          >
            <RotateCcw className="size-3.5" /> Reativar
          </button>
        ) : (
          <button
            onClick={() => onChurn(c)}
            className="btn-ghost inline-flex items-center gap-1 text-xs text-rose-400 hover:bg-rose-500/10"
          >
            <UserX className="size-3.5" /> Churn
          </button>
        )}
      </div>
    </div>
  );
}
