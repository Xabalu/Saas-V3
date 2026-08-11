import type { PlanDoc } from "./plan-doc";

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
  delta?: Record<string, string | number | boolean | null>;
}

export interface ClientAccountData {
  activeService?: "Google" | "Meta" | "Integrado" | string;
  renewalDate?: string;
  mainGoal?: string;
  targetRegion?: string;
  monthlyInvestment?: number;
  paymentMethod?: "PIX" | "Boleto" | "Cartão" | string;
  driveFolderUrl?: string;
  lookerStudioUrl?: string;
  websiteUrl?: string;
  googleAdsId?: string;
  metaBmId?: string;
  metaAdAccountId?: string;
  gtmGa4Id?: string;
  interlocutorName?: string;
  interlocutorWhatsapp?: string;
  mediaResponsible?: string;
  accountNotes?: string;
  reuniao2Date?: string;
  /** Confirmação manual de que a conta saiu do papel (checklist de ativação 8/8). */
  activatedAt?: number;
  /** Pesquisa de satisfação pós-primeiro mês. */
  nps?: { score: number; comment?: string; at: number } | null;
}

export interface Client {
  id?: string;
  name: string;
  company?: string;
  whatsapp?: string;
  email?: string;
  cpfCnpj?: string;
  city?: string;
  uf?: string;
  stage: StageKey;
  nicheId?: string;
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
  reuniao1Date?: string;
  reuniao2Date?: string;
  reason?: string;
  accountData?: ClientAccountData;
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
  id?: string;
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
  id?: string;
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
  id?: string;
  key: StageKey | (string & {});
  label: string;
  color: string;
  order: number;
}

export interface PlanoEscopo {
  id?: string;
  name: string;
  description: string;
  price: number;
  isDefault: boolean;
}

export type PlanoVariant = "google" | "meta" | "absoluto";

/** Plano comercial da Tabela Oficial V3 (editável em "Gerenciar Planos"). */
export interface PlanoComercial {
  id?: string;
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

// ---------------------------------------------------------------------------
// ANÁLISE E CLASSIFICAÇÃO DE CLIENTE (7 plataformas, score 0-100%)
// ---------------------------------------------------------------------------

export type PlatformKey =
  | "gmn"
  | "facebook"
  | "instagram"
  | "site"
  | "waze"
  | "linkedin"
  | "tiktok";

/** '' = não selecionado (placeholder); 'true' = possui presença; 'false' = não possui. */
export type PlatformExists = "" | "true" | "false";

export interface QuestionAnswer {
  /** Escala real da UI: 0 (Não) | 2 (Parcial) | 3 (Sim). */
  score: 0 | 2 | 3;
  critical?: string;
  constructive?: string;
}

export interface PlatformData {
  exists: PlatformExists;
  answers?: Partial<Record<string, QuestionAnswer>>;
  targetUrl?: string;
}

/** Scores 0–100 por plataforma + total (0–100, média aritmética das plataformas ativas). */
export type ClassificationScores = Record<PlatformKey, number> & { total: number };

/** Mapeia direto para Client (name, company, whatsapp, email, cpfCnpj, city, uf, nicheId). */
export interface ClientInfoLike {
  clientName?: string;           // Nome do contato/dono (opcional)
  establishmentName: string;     // Nome do estabelecimento → Client.name (obrigatório)
  company?: string;              // → Client.company
  niche?: string;                // Nome do nicho (display; vindo da IA ou escolhido na UI)
  nicheId?: string;              // FK real p/ niches.id
  origin?: string;               // Origem do lead
  cnpj?: string;                 // → Client.cpfCnpj
  telefone?: string;             // → Client.whatsapp (fallback)
  whatsapp?: string;             // → Client.whatsapp
  email?: string;                // → Client.email (B5)
  city?: string;                 // → Client.city
  uf?: string;                   // → Client.uf
  address?: string;              // Informativo apenas — Client real NÃO tem endereco
  researchDate?: string;         // YYYY-MM-DD
  targetUrl?: string;            // site do cliente
  tags?: string[];
}

export interface AiAudit {
  content: string;               // markdown — renderizado com renderer SEGURO (sem dangerouslySetInnerHTML)
  date: string;                  // ISO; guardar contra vazio (B12)
}

export interface ClassificationData {
  clientInfo: ClientInfoLike;
  platforms: Record<PlatformKey, PlatformData>;
  scores: ClassificationScores;  // sempre recomputado por recomputeScores()
  aiAudit?: AiAudit;
}

/** Snapshot persistido (1 cliente : N snapshots). */
export interface ClassificationSnapshot {
  id: string;
  clientId: string;              // FK lógica p/ clients.id
  data: ClassificationData;      // JSON string no banco
  createdAt: number;
}

/** Linha de app_settings (NVidia NIM). */
export interface AppSettingRow {
  id: string;
  key: string;                   // 'nvidia_api_key' | 'nvidia_model'
  value: string;
  createdAt: number;
  updatedAt: number;
}

/** Contrato seguro que o server devolve pro cliente: NUNCA a chave bruta.
 *  hasKey/model = NVIDIA NIM; hasSearchKey/webSearchEnabled = Tavily (busca web). */
export interface AiSettingsView {
  hasKey: boolean;
  model: string;
  hasSearchKey: boolean;
  webSearchEnabled: boolean;
}

/** Tabela Oficial de Planos V3 — usada como seed e no "Restaurar tabela oficial". */
export const DEFAULT_PLANOS_V3: Omit<PlanoComercial, "id">[] = [
  { code: "PLANO 10", name: "V3 Google Dominante", subtitle: "Unidade Individual", variant: "google", multi: false, tagline: "Exclusivo Google Ads", price: 1897, setup: 1500, assessoria: 997, combustivelGoogle: 900, combustivelMeta: 0, order: 0, isDefault: false },
  { code: "PLANO 11", name: "V3 Google Dominante Multiunidade", subtitle: "Matriz + 1 Unidade", variant: "google", multi: true, tagline: "Exclusivo Google Ads (Multiunidade)", price: 3467, setup: 2500, assessoria: 1867, combustivelGoogle: 1600, combustivelMeta: 0, order: 1, isDefault: false },
  { code: "PLANO 20", name: "V3 Meta Dominante", subtitle: "Unidade Individual", variant: "meta", multi: false, tagline: "Exclusivo Meta Ads", price: 1897, setup: 1500, assessoria: 997, combustivelGoogle: 0, combustivelMeta: 900, order: 2, isDefault: false },
  { code: "PLANO 21", name: "V3 Meta Dominante", subtitle: "Multiunidade (Matriz + 1 Unidade)", variant: "meta", multi: true, tagline: "Exclusivo Meta Ads (Multiunidade)", price: 3467, setup: 2500, assessoria: 1867, combustivelGoogle: 0, combustivelMeta: 1600, order: 3, isDefault: false },
  { code: "PLANO 01", name: "V3 Absoluto Dominante", subtitle: "Unidade Individual", variant: "absoluto", multi: false, tagline: "Google + Meta (Unidade Única)", price: 3467, setup: 2500, assessoria: 1867, combustivelGoogle: 800, combustivelMeta: 800, order: 4, isDefault: true },
  { code: "PLANO 02", name: "V3 Absoluto Dominante Multiunidade", subtitle: "Matriz + 1 Unidade", variant: "absoluto", multi: true, tagline: "Google + Meta (Multiunidade)", price: 6607, setup: 4500, assessoria: 3467, combustivelGoogle: 1600, combustivelMeta: 1600, order: 5, isDefault: false },
];
