import type { PlanDoc } from "./plan-doc";
import Dexie, { type Table } from "dexie";

export type StageKey =
  | "lead"
  | "diagnostico"
  | "proposta"
  | "proposta_analise"
  | "contrato_analise"
  | "cliente"
  | "upsell"
  | "proposta_excluida"
  | "proposta_recusada";

/** Natureza da receita do registro. */
export type RevenueType = "recurring" | "transactional";

/** Ciclo de vida comercial do cliente. */
export type LifecycleStage =
  | "lead"
  | "transactional_customer"
  | "recurring_customer"
  | "churned";

export interface HistoryEntry {
  at: number;
  operator: string;
  action: string;
  from?: StageKey;
  to?: StageKey;
  delta?: Record<string, unknown>;
}

export interface Client {
  id?: number;
  name: string;
  company?: string;
  whatsapp?: string;
  email?: string;
  cpfCnpj?: string;
  city?: string;
  uf?: string;
  stage: StageKey;
  nicheId?: number;
  estimatedValue?: number;
  proposalValue?: number;
  closedValue?: number;
  /** Natureza da receita: recorrente (MRR) ou pontual (isca/tripwire). */
  revenueType?: RevenueType;
  /** Estágio do ciclo de vida comercial. */
  lifecycleStage?: LifecycleStage;
  /** Valor da venda pontual (não entra no MRR). */
  oneOffValue?: number;
  /** Nome do serviço pontual vendido (ex.: Ficha do Google). */
  oneOffService?: string;
  /** Data (epoch ms) da venda/entrega pontual — usada para receita do mês. */
  oneOffAt?: number;
  /** Prazo (epoch ms) da SLA de contato para tentativa de upsell. */
  upsellDueAt?: number;
  responsible?: string;
  reason?: string;
  order: number;
  history: HistoryEntry[];
  createdAt: number;
  updatedAt: number;
}

export interface NicheQuestion {
  id: string;
  title: string;
  body: string;
  enabled: boolean;
  order: number;
  questionNumber: number;
  slideNumber?: number;
}

export interface Niche {
  id?: number;
  name: string;
  slug: string;
  description?: string;
  rawMarkdown?: string;
  systemInstructions?: string;
  questions: NicheQuestion[];
  createdAt: number;
  updatedAt?: number;
}


export interface Slide {
  id: string;
  title: string;
  body: string;
  /** Índice original (1-based) quando o slide veio de um PDF/PPTX. */
  index?: number;
  /** Imagem renderizada (WebP/JPEG em Data URL) quando o slide veio de um arquivo. */
  imageDataUrl?: string;
  width?: number;
  height?: number;
}

export interface Template {
  id?: number;
  type: "RN1" | "RN2";
  name: string;
  /** Nome original do arquivo importado (PDF/PPTX). */
  sourceFileName?: string;
  /** Template pré-selecionado no Modo Palco para este tipo de reunião. */
  isDefault?: boolean;
  slides: Slide[];
  questionInsertAfterSlide: number;
  createdAt: number;
}


export interface PipelineColumn {
  id?: number;
  key: StageKey;
  label: string;
  color: string;
  order: number;
}

export interface PlanoEscopo {
  id?: number;
  name: string;
  description: string;
  price: number;
  isDefault: boolean;
}

export type PlanoVariant = "google" | "meta" | "absoluto";

/** Plano comercial da Tabela Oficial V3 (editável em "Gerenciar Planos"). */
export interface PlanoComercial {
  id?: number;
  code: string;
  name: string;
  subtitle: string;
  variant: PlanoVariant;
  multi: boolean;
  tagline: string;
  price: number;
  setup: number;
  assessoria: number;
  combustivelGoogle: number;
  combustivelMeta: number;
  order: number;
  isDefault?: boolean;
  /** Documento HTML personalizado (colado ou importado) que substitui o A4 padrão. */
  customHtml?: string;
  /** Nome do arquivo .html importado. */
  htmlFileName?: string;
  /** Usa o HTML personalizado no preview/PDF quando disponível. */
  useCustomHtml?: boolean;
  /** Conteúdo editável da folha A4 (WYSIWYG). */
  doc?: PlanDoc;
}

class MethodDB extends Dexie {
  clients!: Table<Client, number>;
  niches!: Table<Niche, number>;
  templates!: Table<Template, number>;
  pipelineColumns!: Table<PipelineColumn, number>;
  planosEscopos!: Table<PlanoEscopo, number>;
  planosComerciais!: Table<PlanoComercial, number>;

  constructor() {
    super("saas-metodo-v3");
    this.version(1).stores({
      clients: "++id, stage, nicheId, order, createdAt, updatedAt",
      niches: "++id, name, createdAt",
      templates: "++id, type, name, createdAt",
      pipelineColumns: "++id, key, order",
      planosEscopos: "++id, name, isDefault",
    });
    this.version(2)
      .stores({
        niches: "++id, name, slug, createdAt, updatedAt",
      })
      .upgrade(async (tx) => {
        await tx
          .table("niches")
          .toCollection()
          .modify((n: any) => {
            n.slug =
              n.slug ??
              String(n.name ?? "")
                .normalize("NFD")
                .replace(/[\u0300-\u036f]/g, "")
                .toLowerCase()
                .replace(/[^a-z0-9]+/g, "-")
                .replace(/^-+|-+$/g, "");
            n.updatedAt = n.updatedAt ?? n.createdAt ?? Date.now();
            n.questions = (n.questions ?? []).map((q: any, i: number) => ({
              id: q.id ?? crypto.randomUUID(),
              title: q.title ?? "",
              body: q.body ?? q.text ?? "",
              enabled: q.enabled ?? q.active ?? true,
              order: q.order ?? i,
              questionNumber: q.questionNumber ?? i + 1,
            }));
          });
      });
    this.version(3)
      .stores({
        planosComerciais: "++id, code, order, isDefault",
      })
      .upgrade(async (tx) => {
        await tx
          .table("clients")
          .toCollection()
          .modify((c: any) => {
            c.revenueType = c.revenueType ?? "recurring";
            c.lifecycleStage =
              c.lifecycleStage ?? (c.stage === "cliente" ? "recurring_customer" : "lead");
          });
      });
    this.version(4)
      .stores({
        planosComerciais: "++id, code, order, isDefault",
      })
      .upgrade(async (tx) => {
        await tx
          .table("planosComerciais")
          .toCollection()
          .modify((p: any) => {
            p.customHtml = p.customHtml ?? "";
            p.htmlFileName = p.htmlFileName ?? "";
            p.useCustomHtml = p.useCustomHtml ?? false;
          });
      });
    this.version(5).stores({
      planosComerciais: "++id, code, order, isDefault",
    });
  }
}


export const db = new MethodDB();

export const DEFAULT_COLUMNS: Omit<PipelineColumn, "id">[] = [
  { key: "lead", label: "QUALIFICAÇÃO", color: "#c5a880", order: 0 },
  { key: "diagnostico", label: "REU. DIAGNÓSTICO", color: "#3b82f6", order: 1 },
  { key: "proposta", label: "REU. PROPOSTA", color: "#8b5cf6", order: 2 },
  { key: "proposta_analise", label: "ANÁLISE PPT", color: "#f59e0b", order: 3 },
  { key: "contrato_analise", label: "ANÁLISE CTT", color: "#f97316", order: 4 },
  { key: "cliente", label: "CLIENTE ATIVO", color: "#10b981", order: 5 },
  { key: "upsell", label: "FILA DE UPSELL", color: "#eab308", order: 6 },
  { key: "proposta_excluida", label: "PPT EXCLUÍDA", color: "#64748b", order: 7 },
  { key: "proposta_recusada", label: "PPT RECUSADA", color: "#ef4444", order: 8 },
];

/** Tabela Oficial de Planos V3 — usada como seed e no "Restaurar tabela oficial". */
export const DEFAULT_PLANOS_V3: Omit<PlanoComercial, "id">[] = [
  { code: "PLANO 10", name: "V3 Google Dominante", subtitle: "Unidade Individual", variant: "google", multi: false, tagline: "Exclusivo Google Ads", price: 1897, setup: 1500, assessoria: 997, combustivelGoogle: 900, combustivelMeta: 0, order: 0, isDefault: false },
  { code: "PLANO 11", name: "V3 Google Dominante Multiunidade", subtitle: "Matriz + 1 Unidade", variant: "google", multi: true, tagline: "Exclusivo Google Ads (Multiunidade)", price: 3467, setup: 2500, assessoria: 1867, combustivelGoogle: 1600, combustivelMeta: 0, order: 1, isDefault: false },
  { code: "PLANO 20", name: "V3 Meta Dominante", subtitle: "Unidade Individual", variant: "meta", multi: false, tagline: "Exclusivo Meta Ads", price: 1897, setup: 1500, assessoria: 997, combustivelGoogle: 0, combustivelMeta: 900, order: 2, isDefault: false },
  { code: "PLANO 21", name: "V3 Meta Dominante", subtitle: "Multiunidade (Matriz + 1 Unidade)", variant: "meta", multi: true, tagline: "Exclusivo Meta Ads (Multiunidade)", price: 3467, setup: 2500, assessoria: 1867, combustivelGoogle: 0, combustivelMeta: 1600, order: 3, isDefault: false },
  { code: "PLANO 01", name: "V3 Absoluto Dominante", subtitle: "Unidade Individual", variant: "absoluto", multi: false, tagline: "Google + Meta (Unidade Única)", price: 3467, setup: 2500, assessoria: 1867, combustivelGoogle: 800, combustivelMeta: 800, order: 4, isDefault: true },
  { code: "PLANO 02", name: "V3 Absoluto Dominante Multiunidade", subtitle: "Matriz + 1 Unidade", variant: "absoluto", multi: true, tagline: "Google + Meta (Multiunidade)", price: 6607, setup: 4500, assessoria: 3467, combustivelGoogle: 1600, combustivelMeta: 1600, order: 5, isDefault: false },
];

async function seed() {
  const colCount = await db.pipelineColumns.count();
  if (colCount === 0) await db.pipelineColumns.bulkAdd(DEFAULT_COLUMNS as PipelineColumn[]);
  else {
    const hasUpsell = await db.pipelineColumns.where("key").equals("upsell").count();
    if (!hasUpsell) {
      const upsell = DEFAULT_COLUMNS.find((c) => c.key === "upsell")!;
      const maxOrder = (await db.pipelineColumns.orderBy("order").last())?.order ?? 0;
      await db.pipelineColumns.add({ ...upsell, order: maxOrder + 1 } as PipelineColumn);
    }
  }

  const planosV3Count = await db.planosComerciais.count();
  if (planosV3Count === 0) await db.planosComerciais.bulkAdd(DEFAULT_PLANOS_V3 as PlanoComercial[]);


  const nicheCount = await db.niches.count();
  if (nicheCount === 0) {
    const now = Date.now();
    const q = (title: string, body: string, i: number): NicheQuestion => ({
      id: crypto.randomUUID(),
      title,
      body,
      enabled: true,
      order: i,
      questionNumber: i + 1,
    });
    const mk = (name: string, slug: string, description: string, pairs: [string, string][]): Niche => {
      const questions = pairs.map(([t, b], i) => q(t, b, i));
      return {
        name,
        slug,
        description,
        createdAt: now,
        updatedAt: now,
        systemInstructions: "",
        rawMarkdown: questions.map((x, i) => `## Pergunta ${i + 1}: ${x.title}\n${x.body}`).join("\n\n") + "\n",
        questions,
      };
    };
    await db.niches.bulkAdd([
      mk("Odontologia", "odontologia", "Clínicas odontológicas e consultórios", [
        ["Especialidades", "Quais especialidades sua clínica oferece hoje?"],
        ["Ticket médio", "Qual o ticket médio por paciente?"],
        ["Origem de pacientes", "De onde vêm hoje os seus pacientes?"],
      ]),
      mk("Estética", "estetica", "Clínicas de estética e beleza", [
        ["Serviços top", "Quais os 3 serviços mais vendidos?"],
        ["Recompra", "Qual a taxa de recompra dos clientes?"],
      ]),
      mk("Direito", "direito", "Escritórios de advocacia", [
        ["Áreas de atuação", "Quais são as áreas do escritório?"],
        ["Honorários", "Como são estruturados os honorários?"],
      ]),
    ]);
  }


  const tplCount = await db.templates.count();
  if (tplCount === 0) {
    const now = Date.now();
    await db.templates.bulkAdd([
      {
        type: "RN1",
        name: "Diagnóstico Padrão",
        questionInsertAfterSlide: 2,
        createdAt: now,
        slides: [
          { id: crypto.randomUUID(), title: "Bem-vindo", body: "Reunião de Diagnóstico Estratégico" },
          { id: crypto.randomUUID(), title: "Sobre nós", body: "Somos especialistas em crescimento comercial." },
          { id: crypto.randomUUID(), title: "Objetivo", body: "Entender o cenário atual do seu negócio." },
          { id: crypto.randomUUID(), title: "Próximos passos", body: "Análise dos dados e proposta comercial." },
        ],
      },
      {
        type: "RN2",
        name: "Proposta Comercial Padrão",
        questionInsertAfterSlide: 1,
        createdAt: now,
        slides: [
          { id: crypto.randomUUID(), title: "Proposta Comercial", body: "Solução personalizada para o seu negócio" },
          { id: crypto.randomUUID(), title: "Diagnóstico", body: "Consolidação do que foi levantado." },
          { id: crypto.randomUUID(), title: "Entregáveis", body: "Escopo detalhado da solução." },
          { id: crypto.randomUUID(), title: "Investimento", body: "Planos Bronze, Prata e Ouro." },
          { id: crypto.randomUUID(), title: "Fechamento", body: "Vamos começar?" },
        ],
      },
    ]);
  }

  const planosCount = await db.planosEscopos.count();
  if (planosCount === 0) {
    await db.planosEscopos.bulkAdd([
      { name: "Bronze", description: "Essencial para começar", price: 1997, isDefault: true },
      { name: "Prata", description: "Solução intermediária", price: 3997, isDefault: false },
      { name: "Ouro", description: "Solução completa premium", price: 6997, isDefault: false },
    ]);
  }
}

let seedPromise: Promise<void> | null = null;
export function ensureSeed() {
  if (typeof window === "undefined") return Promise.resolve();
  if (!seedPromise) seedPromise = seed();
  return seedPromise;
}
