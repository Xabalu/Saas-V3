import type {
  Client,
  Niche,
  Template,
  Slide,
  PipelineColumn,
  PlanoComercial,
  StageKey,
  RevenueType,
  LifecycleStage,
  PlanoVariant,
} from "./db";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
export function generateId(): string {
  return crypto.randomUUID();
}

export function safeJsonParse<T>(jsonStr: unknown, fallback: T): T {
  if (!jsonStr || typeof jsonStr !== "string") return fallback;
  try {
    return JSON.parse(jsonStr) as T;
  } catch {
    return fallback;
  }
}

export function rowToClient(r: Record<string, unknown>): Client {
  const rawNiche = r.niche_id ? String(r.niche_id) : undefined;
  const cleanNicheId = rawNiche && rawNiche !== "null" && rawNiche !== "undefined" ? rawNiche : undefined;
  const accountData = safeJsonParse<Client["accountData"]>(r.account_data, undefined);
  const legacyR1 = r.reuniao1_date ? String(r.reuniao1_date) : undefined;
  const legacyR2 = r.reuniao2_date ? String(r.reuniao2_date) : undefined;

  return {
    id: r.id != null ? String(r.id) : undefined,
    name: String(r.name ?? ""),
    company: r.company ? String(r.company) : undefined,
    whatsapp: r.whatsapp ? String(r.whatsapp) : undefined,
    email: r.email ? String(r.email) : undefined,
    cpfCnpj: r.cpf_cnpj ? String(r.cpf_cnpj) : undefined,
    city: r.city ? String(r.city) : undefined,
    uf: r.uf ? String(r.uf) : undefined,
    stage: (r.stage as StageKey) || "lead",
    nicheId: cleanNicheId,
    estimatedValue: r.estimated_value ? Number(r.estimated_value) : undefined,
    proposalValue: r.proposal_value ? Number(r.proposal_value) : undefined,
    closedValue: r.closed_value ? Number(r.closed_value) : undefined,
    revenueType: (r.revenue_type as RevenueType) || "recurring",
    lifecycleStage: (r.lifecycle_stage as LifecycleStage) || "lead",
    oneOffValue: r.one_off_value ? Number(r.one_off_value) : undefined,
    oneOffService: r.one_off_service ? String(r.one_off_service) : undefined,
    oneOffAt: r.one_off_at ? new Date(String(r.one_off_at)).getTime() : undefined,
    upsellDueAt: r.upsell_due_at ? new Date(String(r.upsell_due_at)).getTime() : undefined,
    responsible: r.responsible ? String(r.responsible) : undefined,
    reason: r.reason ? String(r.reason) : undefined,
    accountData,
    reuniao1Date: (accountData as unknown as Record<string, unknown> | undefined)?.reuniao1Date
      ? String((accountData as unknown as Record<string, unknown>).reuniao1Date)
      : legacyR1,
    reuniao2Date: (accountData as unknown as Record<string, unknown> | undefined)?.reuniao2Date
      ? String((accountData as unknown as Record<string, unknown>).reuniao2Date)
      : legacyR2,
    order: Number(r.order ?? 0),
    history: safeJsonParse<Client["history"]>(r.history, []).map((h) => ({
      ...h,
      at: typeof h.at === "number" ? h.at : new Date(String(h.at)).getTime(),
      delta: typeof h.delta === "string" ? safeJsonParse(h.delta, {}) : (h.delta ?? {}),
    })),
    createdAt: new Date(String(r.created_at)).getTime(),
    updatedAt: new Date(String(r.updated_at)).getTime(),
  };
}

export function rowToNiche(r: Record<string, unknown>): Niche {
  return {
    id: r.id != null ? String(r.id) : undefined,
    name: String(r.name ?? ""),
    slug: String(r.slug ?? ""),
    description: r.description ? String(r.description) : undefined,
    rawMarkdown: r.raw_markdown ? String(r.raw_markdown) : undefined,
    systemInstructions: r.system_instructions ? String(r.system_instructions) : undefined,
    questions: safeJsonParse(r.questions, []),
    createdAt: new Date(String(r.created_at)).getTime(),
    updatedAt: r.updated_at ? new Date(String(r.updated_at)).getTime() : undefined,
  };
}

export function rowToPipelineColumn(r: Record<string, unknown>): PipelineColumn {
  return {
    id: r.id != null ? String(r.id) : undefined,
    key: r.key as StageKey,
    label: String(r.label ?? ""),
    color: String(r.color ?? "#c5a880"),
    order: Number(r.order ?? 0),
  };
}

export function rowToTemplate(r: Record<string, unknown>): Template {
  return {
    id: r.id != null ? String(r.id) : undefined,
    type: r.type as "RN1" | "RN2",
    name: String(r.name ?? ""),
    sourceFileName: r.source_file_name ? String(r.source_file_name) : undefined,
    isDefault: r.is_default === 1 || r.is_default === true,
    slides: [],
    questionInsertAfterSlide: Number(r.question_insert_after_slide ?? 0),
    createdAt: new Date(String(r.created_at)).getTime(),
  };
}

export function rowToSlide(r: Record<string, unknown>): Slide {
  return {
    id: String(r.id ?? ""),
    title: String(r.title ?? ""),
    body: String(r.body ?? ""),
    index: r.index != null ? Number(r.index) : undefined,
    imageDataUrl: r.image_data_url ? String(r.image_data_url) : undefined,
    width: r.width ? Number(r.width) : undefined,
    height: r.height ? Number(r.height) : undefined,
  };
}

export function rowToPlanoComercial(r: Record<string, unknown>): PlanoComercial {
  return {
    id: r.id != null ? String(r.id) : undefined,
    code: String(r.code ?? ""),
    name: String(r.name ?? ""),
    subtitle: String(r.subtitle ?? ""),
    variant: (r.variant as PlanoVariant) || "google",
    multi: r.multi === 1 || r.multi === true,
    tagline: String(r.tagline ?? ""),
    price: Number(r.price ?? 0),
    setup: Number(r.setup ?? 0),
    assessoria: Number(r.assessoria ?? 0),
    combustivelGoogle: Number(r.combustivel_google ?? 0),
    combustivelMeta: Number(r.combustivel_meta ?? 0),
    order: Number(r.order ?? 0),
    isDefault: r.is_default === 1 || r.is_default === true,
    customHtml: r.custom_html ? String(r.custom_html) : undefined,
    htmlFileName: r.html_file_name ? String(r.html_file_name) : undefined,
    useCustomHtml: r.use_custom_html === 1 || r.use_custom_html === true,
    doc: safeJsonParse(r.doc, undefined),
  };
}


// ---------------------------------------------------------------------------
// Slides — inserção em lote (evita N requisições HTTP ao Turso)
// ---------------------------------------------------------------------------
const SLIDE_INSERT_SQL = `INSERT OR REPLACE INTO template_slides (id, owner_id, template_id, "index", title, body, image_path, image_data_url, width, height) VALUES (?, 'default-owner', ?, ?, ?, ?, ?, ?, ?, ?)`;

export function slideInsertBatches(
  templateId: string,
  slides: Slide[],
  chunkSize = 5
): { sql: string; args: unknown[] }[][] {
  const stmts = slides.map((slide, i) => ({
    sql: SLIDE_INSERT_SQL,
    args: [
      slide.id || generateId(),
      templateId,
      slide.index ?? i + 1,
      slide.title,
      slide.body,
      null,
      slide.imageDataUrl ?? null,
      slide.width ?? null,
      slide.height ?? null,
    ] as unknown[],
  }));
  const out: { sql: string; args: unknown[] }[][] = [];
  for (let i = 0; i < stmts.length; i += chunkSize) out.push(stmts.slice(i, i + chunkSize));
  return out;
}
