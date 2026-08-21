import { z } from "zod";

/* ============================================================
   CANONICAL API RESPONSE & ERROR ENVELOPES
   ============================================================ */

export type ApiSuccess<T> = {
  success: true;
  data: T;
  meta?: Record<string, unknown>;
};

export type ApiError = {
  success: false;
  error: {
    code: string;
    message: string;
    details?: Record<string, string[]>;
  };
};

export type ApiResponse<T> = ApiSuccess<T> | ApiError;

export function successResponse<T>(data: T, meta?: Record<string, unknown>): ApiSuccess<T> {
  return { success: true, data, meta };
}

export function errorResponse(
  code: string,
  message: string,
  details?: Record<string, string[]>,
): ApiError {
  return {
    success: false,
    error: {
      code,
      message,
      details,
    },
  };
}

/* ============================================================
   ZOD SCHEMAS & DTOS — CLIENTS
   ============================================================ */

export const StageKeySchema = z.enum([
  "lead",
  "diagnostico",
  "proposta",
  "proposta_analise",
  "contrato_analise",
  "cliente",
  "upsell",
  "proposta_excluida",
  "proposta_recusada",
]);

export const RevenueTypeSchema = z.enum(["recurring", "transactional"]);

export const LifecycleStageSchema = z.enum([
  "lead",
  "transactional_customer",
  "recurring_customer",
  "churned",
]);

export const HistoryEntrySchema = z.object({
  id: z.string().optional(),
  at: z.number(),
  operator: z.string(),
  action: z.string(),
  from: StageKeySchema.optional(),
  to: StageKeySchema.optional(),
  delta: z.record(z.string(), z.union([z.string(), z.number(), z.boolean(), z.null()])).optional(),
});

export const ClientAccountDataSchema = z
  .object({
    activeService: z.string().optional(),
    renewalDate: z.string().optional(),
    mainGoal: z.string().optional(),
    targetRegion: z.string().optional(),
    monthlyInvestment: z.number().optional(),
    paymentMethod: z.string().optional(),
    driveFolderUrl: z.string().optional(),
    lookerStudioUrl: z.string().optional(),
    websiteUrl: z.string().optional(),
    googleAdsId: z.string().optional(),
    metaBmId: z.string().optional(),
    metaAdAccountId: z.string().optional(),
    gtmGa4Id: z.string().optional(),
    interlocutorName: z.string().optional(),
    interlocutorWhatsapp: z.string().optional(),
    mediaResponsible: z.string().optional(),
    accountNotes: z.string().optional(),
    reuniao2Date: z.string().optional(),
    activatedAt: z.number().optional(),
    nps: z
      .object({
        score: z.number(),
        comment: z.string().optional(),
        at: z.number(),
      })
      .nullable()
      .optional(),
  })
  .optional();

export const ClientSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1, "O nome do cliente é obrigatório"),
  company: z.string().optional(),
  whatsapp: z.string().optional(),
  email: z.string().email("E-mail inválido").optional().or(z.literal("")),
  cpfCnpj: z.string().optional(),
  city: z.string().optional(),
  uf: z.string().max(2).optional(),
  stage: StageKeySchema,
  nicheId: z.string().optional(),
  estimatedValue: z.number().optional(),
  proposalValue: z.number().optional(),
  closedValue: z.number().optional(),
  revenueType: RevenueTypeSchema.optional(),
  lifecycleStage: LifecycleStageSchema.optional(),
  oneOffValue: z.number().optional(),
  oneOffService: z.string().optional(),
  oneOffAt: z.number().optional(),
  upsellDueAt: z.number().optional(),
  responsible: z.string().optional(),
  reuniao1Date: z.string().optional(),
  reuniao2Date: z.string().optional(),
  reason: z.string().optional(),
  accountData: ClientAccountDataSchema,
  order: z.number().default(0),
  history: z.array(HistoryEntrySchema).default([]),
  createdAt: z.number(),
  updatedAt: z.number(),
});

export const CreateClientInputSchema = ClientSchema.omit({
  id: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  createdAt: z.number().optional(),
  updatedAt: z.number().optional(),
});

export const UpdateClientInputSchema = z.object({
  id: z.string().min(1, "ID do cliente é obrigatório"),
  patch: ClientSchema.partial().omit({ id: true }),
  newHistory: z.array(HistoryEntrySchema).optional(),
});

export type CreateClientInput = z.infer<typeof CreateClientInputSchema>;
export type UpdateClientInput = z.infer<typeof UpdateClientInputSchema>;

/* ============================================================
   ZOD SCHEMAS & DTOS — NICHES
   ============================================================ */

export const NicheQuestionSchema = z.object({
  id: z.string(),
  title: z.string(),
  body: z.string(),
  enabled: z.boolean(),
  order: z.number(),
  questionNumber: z.number(),
  slideNumber: z.number().optional(),
});

export const NicheSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1, "Nome do nicho é obrigatório"),
  slug: z.string().min(1, "Slug do nicho é obrigatório"),
  description: z.string().optional(),
  rawMarkdown: z.string().optional(),
  systemInstructions: z.string().optional(),
  questions: z.array(NicheQuestionSchema).default([]),
  createdAt: z.number(),
  updatedAt: z.number().optional(),
});

export const CreateNicheInputSchema = NicheSchema.omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const UpdateNicheInputSchema = z.object({
  id: z.string().min(1, "ID do nicho é obrigatório"),
  patch: NicheSchema.partial().omit({ id: true }),
});

export type CreateNicheInput = z.infer<typeof CreateNicheInputSchema>;
export type UpdateNicheInput = z.infer<typeof UpdateNicheInputSchema>;

/* ============================================================
   ZOD SCHEMAS & DTOS — PIPELINE & TEMPLATES
   ============================================================ */

export const PipelineColumnSchema = z.object({
  id: z.string().optional(),
  key: StageKeySchema,
  label: z.string(),
  color: z.string(),
  order: z.number(),
});

export const SlideSchema = z.object({
  id: z.string(),
  title: z.string(),
  body: z.string(),
  index: z.number().optional(),
  imageDataUrl: z.string().optional(),
  width: z.number().optional(),
  height: z.number().optional(),
});

export const TemplateSchema = z.object({
  id: z.string().optional(),
  type: z.enum(["RN1", "RN2"]),
  name: z.string().min(1, "Nome do template é obrigatório"),
  sourceFileName: z.string().optional(),
  isDefault: z.boolean().default(false),
  slides: z.array(SlideSchema).default([]),
  questionInsertAfterSlide: z.number().default(0),
  createdAt: z.number(),
});

export const CreateTemplateInputSchema = TemplateSchema.omit({
  id: true,
  createdAt: true,
});

export const UpdateTemplateInputSchema = z.object({
  id: z.string().min(1, "ID do template é obrigatório"),
  patch: TemplateSchema.partial().omit({ id: true }),
});

/* ============================================================
   ZOD SCHEMAS & DTOS — PLANOS COMERCIAIS
   ============================================================ */

export const PlanoVariantSchema = z.enum(["google", "meta", "combo", "custom"]);

export const PlanoComercialSchema = z.object({
  id: z.string().optional(),
  code: z.string().min(1, "Código do plano é obrigatório"),
  name: z.string().min(1, "Nome do plano é obrigatório"),
  subtitle: z.string().optional(),
  variant: PlanoVariantSchema,
  multi: z.boolean().default(false),
  tagline: z.string().optional(),
  price: z.number().min(0),
  setup: z.number().min(0).default(0),
  assessoria: z.number().min(0).default(0),
  combustivelGoogle: z.number().min(0).default(0),
  combustivelMeta: z.number().min(0).default(0),
  order: z.number().default(0),
  isDefault: z.boolean().default(false),
  customHtml: z.string().optional(),
  htmlFileName: z.string().optional(),
  useCustomHtml: z.boolean().default(false),
  doc: z.record(z.string(), z.unknown()).optional(),
});

export const CreatePlanoInputSchema = PlanoComercialSchema.omit({ id: true });
export const UpdatePlanoInputSchema = z.object({
  id: z.string().min(1, "ID do plano é obrigatório"),
  patch: PlanoComercialSchema.partial().omit({ id: true }),
});

/* ============================================================
   ZOD SCHEMAS & DTOS — AI & CLASSIFICAÇÃO
   ============================================================ */

export const SaveAiSettingsInputSchema = z.object({
  apiKey: z.string().optional(),
  model: z.string().optional(),
  searchKey: z.string().optional(),
  webSearchEnabled: z.boolean().optional(),
});

export const RunClassificationAiInputSchema = z.object({
  cnpj: z.string().optional(),
  companyName: z.string(),
  city: z.string().optional(),
  uf: z.string().optional(),
  model: z.string().optional(),
});

/* ============================================================
   CENTRALIZED QUERY KEYS FACTORY
   ============================================================ */

export const apiQueryKeys = {
  clients: {
    all: ["clients"] as const,
    list: (filters?: Record<string, unknown>) => ["clients", "list", filters ?? {}] as const,
    detail: (id: string) => ["clients", "detail", id] as const,
  },
  niches: {
    all: ["niches"] as const,
    list: () => ["niches", "list"] as const,
    detail: (id: string) => ["niches", "detail", id] as const,
  },
  pipeline: {
    columns: ["pipelineColumns"] as const,
  },
  templates: {
    all: ["templates"] as const,
    list: () => ["templates", "list"] as const,
    detail: (id: string) => ["templates", "detail", id] as const,
  },
  planos: {
    all: ["planosComerciais"] as const,
    list: () => ["planosComerciais", "list"] as const,
    detail: (id: string) => ["planosComerciais", "detail", id] as const,
  },
  snapshots: {
    monthly: ["monthlySnapshots"] as const,
  },
  classifications: {
    byClient: (clientId: string) => ["classifications", "byClient", clientId] as const,
  },
  ai: {
    settings: ["aiSettings"] as const,
  },
};
