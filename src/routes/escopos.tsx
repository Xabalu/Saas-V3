import { createFileRoute } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { useMemo, useState } from "react";
import { Printer, RotateCcw, Settings2, FileText, User2, Calendar, ShieldCheck, ClipboardList, Layers } from "lucide-react";
import { z } from "zod";
import { db } from "@/lib/db";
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

type Variant = "google" | "meta" | "absoluto";

interface PlanoV3 {
  code: string;              // "PLANO 10"
  name: string;              // "V3 Google Dominante"
  subtitle: string;          // "Unidade Individual"
  variant: Variant;
  multi: boolean;
  tagline: string;           // "Exclusivo Google Ads"
  price: number;             // mensalidade (Mesa Corrente Mínima)
  setup: number;             // Infraestrutura estrutural
  assessoria: number;        // Assessoria de Gestão
  combustivelGoogle: number;
  combustivelMeta: number;
}

const PLANOS: PlanoV3[] = [
  { code: "PLANO 10", name: "V3 Google Dominante", subtitle: "Unidade Individual", variant: "google", multi: false, tagline: "Exclusivo Google Ads", price: 1897, setup: 1500, assessoria: 997, combustivelGoogle: 900, combustivelMeta: 0 },
  { code: "PLANO 11", name: "V3 Google Dominante Multiunidade", subtitle: "Matriz + 1 Unidade", variant: "google", multi: true, tagline: "Exclusivo Google Ads (Multiunidade)", price: 3467, setup: 2500, assessoria: 1867, combustivelGoogle: 1600, combustivelMeta: 0 },
  { code: "PLANO 20", name: "V3 Meta Dominante", subtitle: "Unidade Individual", variant: "meta", multi: false, tagline: "Exclusivo Meta Ads", price: 1897, setup: 1500, assessoria: 997, combustivelGoogle: 0, combustivelMeta: 900 },
  { code: "PLANO 21", name: "V3 Meta Dominante", subtitle: "Multiunidade (Matriz + 1 Unidade)", variant: "meta", multi: true, tagline: "Exclusivo Meta Ads (Multiunidade)", price: 3467, setup: 2500, assessoria: 1867, combustivelGoogle: 0, combustivelMeta: 1600 },
  { code: "PLANO 01", name: "V3 Absoluto Dominante", subtitle: "Unidade Individual", variant: "absoluto", multi: false, tagline: "Google + Meta (Unidade Única)", price: 3467, setup: 2500, assessoria: 1867, combustivelGoogle: 800, combustivelMeta: 800 },
  { code: "PLANO 02", name: "V3 Absoluto Dominante Multiunidade", subtitle: "Matriz + 1 Unidade", variant: "absoluto", multi: true, tagline: "Google + Meta (Multiunidade)", price: 6607, setup: 4500, assessoria: 3467, combustivelGoogle: 1600, combustivelMeta: 1600 },
];

const NIVEIS_ACESSO = ["Restrito / Corporativo", "Confidencial", "Público"] as const;
const STATUS_DOC = ["Tabela Oficial V3", "Proposta em Análise", "Versão Preliminar"] as const;

const DEFAULT_CODE = "PLANO 01";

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
  const [planoCode, setPlanoCode] = useState<string>(DEFAULT_CODE);

  const plano = useMemo(() => PLANOS.find((p) => p.code === planoCode) ?? PLANOS[0], [planoCode]);
  const client = selectedClientId ? clients.find((c) => c.id === selectedClientId) : preSelected;
  const clientDisplay = companyName.trim() || client?.company || client?.name || "";

  const restoreDefaults = () => {
    setCompanyName("");
    setDataEmissao(new Date().toISOString().slice(0, 10));
    setNivelAcesso(NIVEIS_ACESSO[0]);
    setStatusDoc(STATUS_DOC[0]);
    setPlanoCode(DEFAULT_CODE);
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
              <button className="btn-ghost press inline-flex items-center gap-1.5 text-xs">
                <Settings2 className="size-3.5" /> Gerenciar Planos
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 stagger-children">
              {PLANOS.map((p) => {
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
            <div className="a4-page a4-corporate animate-fade-in">
              <A4Header plano={plano} nivelAcesso={nivelAcesso} dataEmissao={dataEmissao} statusDoc={statusDoc} />
              <A4PlanBanner plano={plano} clientDisplay={clientDisplay} />
              <A4Deliverables plano={plano} />
              <A4InvestmentTable plano={plano} />
              <A4Insight />
              <A4Footer />
            </div>
          </div>
        </div>
      </div>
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
