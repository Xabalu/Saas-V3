import { createServerFn } from "@tanstack/react-start";
import type { InValue } from "@libsql/client";
import { turso } from "./turso";
import {
  DEFAULT_COLUMNS,
  DEFAULT_PLANOS_V3,
  type Client,
  type Niche,
  type Template,
  type Slide,
  type PipelineColumn,
  type PlanoComercial,
  type PlanoEscopo,
  type HistoryEntry,
  type StageKey,
  type RevenueType,
  type LifecycleStage,
  type PlanoVariant,
} from "./db";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function generateId(): string {
  return crypto.randomUUID();
}

function rowToClient(r: Record<string, unknown>): Client {
  return {
    id: Number(r.id) || undefined,
    name: String(r.name ?? ""),
    company: r.company ? String(r.company) : undefined,
    whatsapp: r.whatsapp ? String(r.whatsapp) : undefined,
    email: r.email ? String(r.email) : undefined,
    cpfCnpj: r.cpf_cnpj ? String(r.cpf_cnpj) : undefined,
    city: r.city ? String(r.city) : undefined,
    uf: r.uf ? String(r.uf) : undefined,
    stage: (r.stage as StageKey) || "lead",
    nicheId: r.niche_id ? Number(r.niche_id) : undefined,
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
    order: Number(r.order ?? 0),
    history: r.history ? JSON.parse(String(r.history)) : [],
    createdAt: new Date(String(r.created_at)).getTime(),
    updatedAt: new Date(String(r.updated_at)).getTime(),
  };
}

function rowToNiche(r: Record<string, unknown>): Niche {
  return {
    id: Number(r.id) || undefined,
    name: String(r.name ?? ""),
    slug: String(r.slug ?? ""),
    description: r.description ? String(r.description) : undefined,
    rawMarkdown: r.raw_markdown ? String(r.raw_markdown) : undefined,
    systemInstructions: r.system_instructions ? String(r.system_instructions) : undefined,
    questions: r.questions ? JSON.parse(String(r.questions)) : [],
    createdAt: new Date(String(r.created_at)).getTime(),
    updatedAt: r.updated_at ? new Date(String(r.updated_at)).getTime() : undefined,
  };
}

function rowToPipelineColumn(r: Record<string, unknown>): PipelineColumn {
  return {
    id: Number(r.id) || undefined,
    key: r.key as StageKey,
    label: String(r.label ?? ""),
    color: String(r.color ?? "#c5a880"),
    order: Number(r.order ?? 0),
  };
}

function rowToTemplate(r: Record<string, unknown>): Template {
  return {
    id: Number(r.id) || undefined,
    type: r.type as "RN1" | "RN2",
    name: String(r.name ?? ""),
    sourceFileName: r.source_file_name ? String(r.source_file_name) : undefined,
    isDefault: r.is_default === 1 || r.is_default === true,
    slides: [],
    questionInsertAfterSlide: Number(r.question_insert_after_slide ?? 0),
    createdAt: new Date(String(r.created_at)).getTime(),
  };
}

function rowToSlide(r: Record<string, unknown>): Slide {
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

function rowToPlanoComercial(r: Record<string, unknown>): PlanoComercial {
  return {
    id: Number(r.id) || undefined,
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
    doc: r.doc ? JSON.parse(String(r.doc)) : undefined,
  };
}

// ---------------------------------------------------------------------------
// CLIENTS
// ---------------------------------------------------------------------------
export const getClients = createServerFn({ method: "GET" }).handler(async () => {
  const rs = await turso.execute(
    `SELECT *, (SELECT json_group_array(json_object('id',id,'operator',operator,'action',action,'from_stage',from_stage,'to_stage',to_stage,'at',at,'delta',delta)) FROM client_history WHERE client_id = clients.id ORDER BY at DESC) as history FROM clients ORDER BY "order" ASC`
  );
  return rs.rows.map((r) => rowToClient(r as unknown as Record<string, unknown>));
});

export const getClient = createServerFn({ method: "GET" })
  .validator((id: string) => id)
  .handler(async ({ data: id }) => {
    const rs = await turso.execute({ sql: "SELECT * FROM clients WHERE id = ?", args: [id] });
    if (!rs.rows[0]) return null;
    const row = rs.rows[0] as unknown as Record<string, unknown>;
    // Fetch history
    const histRs = await turso.execute({ sql: "SELECT * FROM client_history WHERE client_id = ? ORDER BY at DESC", args: [id] });
    const history = histRs.rows.map((h) => {
      const hr = h as unknown as Record<string, unknown>;
      return { id: String(hr.id), at: new Date(String(hr.at)).getTime(), operator: String(hr.operator ?? ""), action: String(hr.action ?? ""), from: hr.from_stage as StageKey | undefined, to: hr.to_stage as StageKey | undefined, delta: hr.delta ? JSON.parse(String(hr.delta)) : undefined };
    });
    return { ...rowToClient(row), history } as Client;
  });

export const createClient = createServerFn({ method: "POST" })
  .validator((data: Omit<Client, "id">) => data)
  .handler(async ({ data }) => {
    const id = generateId();
    const now = new Date().toISOString();
    await turso.execute({
      sql: `INSERT INTO clients (id, owner_id, name, company, whatsapp, email, cpf_cnpj, city, uf, stage, niche_id, "order", estimated_value, proposal_value, closed_value, revenue_type, lifecycle_stage, one_off_value, one_off_service, one_off_at, upsell_due_at, responsible, reason, created_at, updated_at)
            VALUES (?, 'default-owner', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        id, data.name, data.company ?? null, data.whatsapp ?? null, data.email ?? null, data.cpfCnpj ?? null,
        data.city ?? null, data.uf ?? null, data.stage, data.nicheId ? String(data.nicheId) : null, data.order,
        data.estimatedValue ?? 0, data.proposalValue ?? 0, data.closedValue ?? 0,
        data.revenueType ?? "recurring", data.lifecycleStage ?? "lead",
        data.oneOffValue ?? null, data.oneOffService ?? null,
        data.oneOffAt ? new Date(data.oneOffAt).toISOString() : null,
        data.upsellDueAt ? new Date(data.upsellDueAt).toISOString() : null,
        data.responsible ?? null, data.reason ?? null, now, now,
      ],
    });
    // Insert history entries
    if (data.history?.length) {
      for (const h of data.history) {
        await turso.execute({
          sql: `INSERT INTO client_history (id, owner_id, client_id, operator, action, from_stage, to_stage, delta, at) VALUES (?, 'default-owner', ?, ?, ?, ?, ?, ?, ?)`,
          args: [generateId(), id, h.operator, h.action, h.from ?? null, h.to ?? null, h.delta ? JSON.stringify(h.delta) : "{}", new Date(h.at).toISOString()],
        });
      }
    }
    return id;
  });

export const updateClient = createServerFn({ method: "POST" })
  .validator((data: { id: string; patch: Partial<Client>; newHistory?: HistoryEntry[] }) => data)
  .handler(async ({ data: { id, patch, newHistory } }) => {
    const sets: string[] = [];
    const args: unknown[] = [];

    if (patch.name !== undefined) { sets.push("name = ?"); args.push(patch.name); }
    if (patch.company !== undefined) { sets.push("company = ?"); args.push(patch.company); }
    if (patch.whatsapp !== undefined) { sets.push("whatsapp = ?"); args.push(patch.whatsapp); }
    if (patch.email !== undefined) { sets.push("email = ?"); args.push(patch.email); }
    if (patch.cpfCnpj !== undefined) { sets.push("cpf_cnpj = ?"); args.push(patch.cpfCnpj); }
    if (patch.city !== undefined) { sets.push("city = ?"); args.push(patch.city); }
    if (patch.uf !== undefined) { sets.push("uf = ?"); args.push(patch.uf); }
    if (patch.stage !== undefined) { sets.push("stage = ?"); args.push(patch.stage); }
    if (patch.nicheId !== undefined) { sets.push("niche_id = ?"); args.push(String(patch.nicheId)); }
    if (patch.order !== undefined) { sets.push('"order" = ?'); args.push(patch.order); }
    if (patch.estimatedValue !== undefined) { sets.push("estimated_value = ?"); args.push(patch.estimatedValue); }
    if (patch.proposalValue !== undefined) { sets.push("proposal_value = ?"); args.push(patch.proposalValue); }
    if (patch.closedValue !== undefined) { sets.push("closed_value = ?"); args.push(patch.closedValue); }
    if (patch.revenueType !== undefined) { sets.push("revenue_type = ?"); args.push(patch.revenueType); }
    if (patch.lifecycleStage !== undefined) { sets.push("lifecycle_stage = ?"); args.push(patch.lifecycleStage); }
    if (patch.oneOffValue !== undefined) { sets.push("one_off_value = ?"); args.push(patch.oneOffValue); }
    if (patch.oneOffService !== undefined) { sets.push("one_off_service = ?"); args.push(patch.oneOffService); }
    if (patch.oneOffAt !== undefined) { sets.push("one_off_at = ?"); args.push(patch.oneOffAt ? new Date(patch.oneOffAt).toISOString() : null); }
    if (patch.upsellDueAt !== undefined) { sets.push("upsell_due_at = ?"); args.push(patch.upsellDueAt ? new Date(patch.upsellDueAt).toISOString() : null); }
    if (patch.responsible !== undefined) { sets.push("responsible = ?"); args.push(patch.responsible); }
    if (patch.reason !== undefined) { sets.push("reason = ?"); args.push(patch.reason); }

    sets.push("updated_at = ?");
    args.push(new Date().toISOString());
    args.push(id);

    if (sets.length > 1) {
      await turso.execute({ sql: `UPDATE clients SET ${sets.join(", ")} WHERE id = ?`, args: args as InValue[] });
    }

    if (newHistory?.length) {
      for (const h of newHistory) {
        await turso.execute({
          sql: `INSERT INTO client_history (id, owner_id, client_id, operator, action, from_stage, to_stage, delta, at) VALUES (?, 'default-owner', ?, ?, ?, ?, ?, ?, ?)`,
          args: [generateId(), id, h.operator, h.action, h.from ?? null, h.to ?? null, h.delta ? JSON.stringify(h.delta) : "{}", new Date(h.at).toISOString()],
        });
      }
    }
  });

export const deleteClient = createServerFn({ method: "POST" })
  .validator((id: string) => id)
  .handler(async ({ data: id }) => {
    await turso.execute({ sql: "DELETE FROM client_history WHERE client_id = ?", args: [id] });
    await turso.execute({ sql: "DELETE FROM clients WHERE id = ?", args: [id] });
  });

// ---------------------------------------------------------------------------
// NICHES
// ---------------------------------------------------------------------------
export const getNiches = createServerFn({ method: "GET" }).handler(async () => {
  const rs = await turso.execute("SELECT * FROM niches ORDER BY name ASC");
  return rs.rows.map((r) => rowToNiche(r as unknown as Record<string, unknown>));
});

export const createNiche = createServerFn({ method: "POST" })
  .validator((data: Omit<Niche, "id">) => data)
  .handler(async ({ data }) => {
    const id = generateId();
    const now = new Date().toISOString();
    await turso.execute({
      sql: `INSERT INTO niches (id, owner_id, name, slug, description, raw_markdown, system_instructions, questions, created_at, updated_at) VALUES (?, 'default-owner', ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [id, data.name, data.slug, data.description ?? null, data.rawMarkdown ?? null, data.systemInstructions ?? null, JSON.stringify(data.questions ?? []), now, now],
    });
    return id;
  });

export const updateNiche = createServerFn({ method: "POST" })
  .validator((data: { id: string; patch: Partial<Niche> }) => data)
  .handler(async ({ data: { id, patch } }) => {
    const sets: string[] = [];
    const args: unknown[] = [];
    if (patch.name !== undefined) { sets.push("name = ?"); args.push(patch.name); }
    if (patch.slug !== undefined) { sets.push("slug = ?"); args.push(patch.slug); }
    if (patch.description !== undefined) { sets.push("description = ?"); args.push(patch.description); }
    if (patch.rawMarkdown !== undefined) { sets.push("raw_markdown = ?"); args.push(patch.rawMarkdown); }
    if (patch.systemInstructions !== undefined) { sets.push("system_instructions = ?"); args.push(patch.systemInstructions); }
    if (patch.questions !== undefined) { sets.push("questions = ?"); args.push(JSON.stringify(patch.questions)); }
    sets.push("updated_at = ?"); args.push(new Date().toISOString());
    args.push(id);
    await turso.execute({ sql: `UPDATE niches SET ${sets.join(", ")} WHERE id = ?`, args: args as InValue[] });
  });

export const deleteNiche = createServerFn({ method: "POST" })
  .validator((id: string) => id)
  .handler(async ({ data: id }) => {
    await turso.execute({ sql: "DELETE FROM niches WHERE id = ?", args: [id] });
  });

// ---------------------------------------------------------------------------
// PIPELINE COLUMNS
// ---------------------------------------------------------------------------
export const getPipelineColumns = createServerFn({ method: "GET" }).handler(async () => {
  let rs = await turso.execute('SELECT * FROM pipeline_columns ORDER BY "order" ASC');
  if (rs.rows.length === 0) {
    for (const c of DEFAULT_COLUMNS) {
      await turso.execute({
        sql: `INSERT INTO pipeline_columns (id, owner_id, key, label, color, "order", created_at) VALUES (?, 'default-owner', ?, ?, ?, ?, datetime('now'))`,
        args: [generateId(), c.key, c.label, c.color, c.order],
      });
    }
    rs = await turso.execute('SELECT * FROM pipeline_columns ORDER BY "order" ASC');
  }
  return rs.rows.map((r) => rowToPipelineColumn(r as unknown as Record<string, unknown>));
});

export const upsertPipelineColumns = createServerFn({ method: "POST" })
  .validator((cols: PipelineColumn[]) => cols)
  .handler(async ({ data: cols }) => {
    for (const c of cols) {
      await turso.execute({
        sql: `INSERT OR REPLACE INTO pipeline_columns (id, owner_id, key, label, color, "order", created_at) VALUES (?, 'default-owner', ?, ?, ?, ?, datetime('now'))`,
        args: [c.id ? String(c.id) : generateId(), c.key, c.label, c.color, c.order],
      });
    }
  });

// ---------------------------------------------------------------------------
// TEMPLATES
// ---------------------------------------------------------------------------
export const getTemplates = createServerFn({ method: "GET" }).handler(async () => {
  const rs = await turso.execute("SELECT * FROM templates ORDER BY created_at DESC");
  const templates: Template[] = [];
  for (const r of rs.rows) {
    const row = r as unknown as Record<string, unknown>;
    const tpl = rowToTemplate(row);
    // Fetch slides
    const slidesRs = await turso.execute({ sql: 'SELECT * FROM template_slides WHERE template_id = ? ORDER BY "index" ASC', args: [String(row.id)] });
    tpl.slides = slidesRs.rows.map((s) => rowToSlide(s as unknown as Record<string, unknown>));
    templates.push(tpl);
  }
  return templates;
});

export const getTemplate = createServerFn({ method: "GET" })
  .validator((id: string) => id)
  .handler(async ({ data: id }) => {
    const rs = await turso.execute({ sql: "SELECT * FROM templates WHERE id = ?", args: [id] });
    if (!rs.rows[0]) return null;
    const tpl = rowToTemplate(rs.rows[0] as unknown as Record<string, unknown>);
    const slidesRs = await turso.execute({ sql: 'SELECT * FROM template_slides WHERE template_id = ? ORDER BY "index" ASC', args: [id] });
    tpl.slides = slidesRs.rows.map((s) => rowToSlide(s as unknown as Record<string, unknown>));
    return tpl;
  });

export const createTemplate = createServerFn({ method: "POST" })
  .validator((data: Omit<Template, "id">) => data)
  .handler(async ({ data }) => {
    const id = generateId();
    const now = new Date().toISOString();
    await turso.execute({
      sql: `INSERT INTO templates (id, owner_id, type, name, source_file_name, is_default, question_insert_after_slide, created_at, updated_at) VALUES (?, 'default-owner', ?, ?, ?, ?, ?, ?, ?)`,
      args: [id, data.type, data.name, data.sourceFileName ?? null, data.isDefault ? 1 : 0, data.questionInsertAfterSlide, now, now],
    });
    for (const slide of data.slides) {
      await turso.execute({
        sql: `INSERT INTO template_slides (id, owner_id, template_id, "index", title, body, image_path, image_data_url, width, height) VALUES (?, 'default-owner', ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [slide.id || generateId(), id, slide.index ?? 0, slide.title, slide.body, null, slide.imageDataUrl ?? null, slide.width ?? null, slide.height ?? null],
      });
    }
    return id;
  });

export const updateTemplate = createServerFn({ method: "POST" })
  .validator((data: { id: string; patch: Partial<Template> }) => data)
  .handler(async ({ data: { id, patch } }) => {
    const sets: string[] = [];
    const args: unknown[] = [];
    if (patch.name !== undefined) { sets.push("name = ?"); args.push(patch.name); }
    if (patch.type !== undefined) { sets.push("type = ?"); args.push(patch.type); }
    if (patch.sourceFileName !== undefined) { sets.push("source_file_name = ?"); args.push(patch.sourceFileName); }
    if (patch.isDefault !== undefined) { sets.push("is_default = ?"); args.push(patch.isDefault ? 1 : 0); }
    if (patch.questionInsertAfterSlide !== undefined) { sets.push("question_insert_after_slide = ?"); args.push(patch.questionInsertAfterSlide); }
    sets.push("updated_at = ?"); args.push(new Date().toISOString());
    args.push(id);
    await turso.execute({ sql: `UPDATE templates SET ${sets.join(", ")} WHERE id = ?`, args: args as InValue[] });

    if (patch.slides !== undefined) {
      await turso.execute({ sql: "DELETE FROM template_slides WHERE template_id = ?", args: [id] });
      for (const slide of patch.slides) {
        await turso.execute({
          sql: `INSERT INTO template_slides (id, owner_id, template_id, "index", title, body, image_path, image_data_url, width, height) VALUES (?, 'default-owner', ?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [slide.id || generateId(), id, slide.index ?? 0, slide.title, slide.body, null, slide.imageDataUrl ?? null, slide.width ?? null, slide.height ?? null],
        });
      }
    }
  });

export const deleteTemplate = createServerFn({ method: "POST" })
  .validator((id: string) => id)
  .handler(async ({ data: id }) => {
    await turso.execute({ sql: "DELETE FROM template_slides WHERE template_id = ?", args: [id] });
    await turso.execute({ sql: "DELETE FROM templates WHERE id = ?", args: [id] });
  });

// ---------------------------------------------------------------------------
// PLANOS COMERCIAIS
// ---------------------------------------------------------------------------
export const getPlanosComerciais = createServerFn({ method: "GET" }).handler(async () => {
  let rs = await turso.execute('SELECT * FROM planos_comerciais ORDER BY "order" ASC');
  if (rs.rows.length === 0) {
    for (const p of DEFAULT_PLANOS_V3) {
      const id = generateId();
      const now = new Date().toISOString();
      await turso.execute({
        sql: `INSERT INTO planos_comerciais (id, owner_id, code, name, subtitle, variant, multi, tagline, price, setup, assessoria, combustivel_google, combustivel_meta, "order", is_default, custom_html, html_file_name, use_custom_html, doc, created_at, updated_at) VALUES (?, 'default-owner', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [id, p.code, p.name, p.subtitle, p.variant, p.multi ? 1 : 0, p.tagline, p.price, p.setup, p.assessoria, p.combustivelGoogle, p.combustivelMeta, p.order, p.isDefault ? 1 : 0, p.customHtml ?? null, p.htmlFileName ?? null, p.useCustomHtml ? 1 : 0, p.doc ? JSON.stringify(p.doc) : null, now, now],
      });
    }
    rs = await turso.execute('SELECT * FROM planos_comerciais ORDER BY "order" ASC');
  }
  return rs.rows.map((r) => rowToPlanoComercial(r as unknown as Record<string, unknown>));
});

export const createPlanoComercial = createServerFn({ method: "POST" })
  .validator((data: Omit<PlanoComercial, "id">) => data)
  .handler(async ({ data }) => {
    const id = generateId();
    const now = new Date().toISOString();
    await turso.execute({
      sql: `INSERT INTO planos_comerciais (id, owner_id, code, name, subtitle, variant, multi, tagline, price, setup, assessoria, combustivel_google, combustivel_meta, "order", is_default, custom_html, html_file_name, use_custom_html, doc, created_at, updated_at) VALUES (?, 'default-owner', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [id, data.code, data.name, data.subtitle, data.variant, data.multi ? 1 : 0, data.tagline, data.price, data.setup, data.assessoria, data.combustivelGoogle, data.combustivelMeta, data.order, data.isDefault ? 1 : 0, data.customHtml ?? null, data.htmlFileName ?? null, data.useCustomHtml ? 1 : 0, data.doc ? JSON.stringify(data.doc) : null, now, now],
    });
    return id;
  });

export const updatePlanoComercial = createServerFn({ method: "POST" })
  .validator((data: { id: string; patch: Partial<PlanoComercial> }) => data)
  .handler(async ({ data: { id, patch } }) => {
    const sets: string[] = [];
    const args: unknown[] = [];
    if (patch.code !== undefined) { sets.push("code = ?"); args.push(patch.code); }
    if (patch.name !== undefined) { sets.push("name = ?"); args.push(patch.name); }
    if (patch.subtitle !== undefined) { sets.push("subtitle = ?"); args.push(patch.subtitle); }
    if (patch.variant !== undefined) { sets.push("variant = ?"); args.push(patch.variant); }
    if (patch.multi !== undefined) { sets.push("multi = ?"); args.push(patch.multi ? 1 : 0); }
    if (patch.tagline !== undefined) { sets.push("tagline = ?"); args.push(patch.tagline); }
    if (patch.price !== undefined) { sets.push("price = ?"); args.push(patch.price); }
    if (patch.setup !== undefined) { sets.push("setup = ?"); args.push(patch.setup); }
    if (patch.assessoria !== undefined) { sets.push("assessoria = ?"); args.push(patch.assessoria); }
    if (patch.combustivelGoogle !== undefined) { sets.push("combustivel_google = ?"); args.push(patch.combustivelGoogle); }
    if (patch.combustivelMeta !== undefined) { sets.push("combustivel_meta = ?"); args.push(patch.combustivelMeta); }
    if (patch.order !== undefined) { sets.push('"order" = ?'); args.push(patch.order); }
    if (patch.isDefault !== undefined) { sets.push("is_default = ?"); args.push(patch.isDefault ? 1 : 0); }
    if (patch.customHtml !== undefined) { sets.push("custom_html = ?"); args.push(patch.customHtml); }
    if (patch.htmlFileName !== undefined) { sets.push("html_file_name = ?"); args.push(patch.htmlFileName); }
    if (patch.useCustomHtml !== undefined) { sets.push("use_custom_html = ?"); args.push(patch.useCustomHtml ? 1 : 0); }
    if (patch.doc !== undefined) { sets.push("doc = ?"); args.push(patch.doc ? JSON.stringify(patch.doc) : null); }
    sets.push("updated_at = ?"); args.push(new Date().toISOString());
    args.push(id);
    await turso.execute({ sql: `UPDATE planos_comerciais SET ${sets.join(", ")} WHERE id = ?`, args: args as InValue[] });
  });

export const deletePlanoComercial = createServerFn({ method: "POST" })
  .validator((id: string) => id)
  .handler(async ({ data: id }) => {
    await turso.execute({ sql: "DELETE FROM planos_comerciais WHERE id = ?", args: [id] });
  });

export const clearAndSeedPlanosComerciais = createServerFn({ method: "POST" })
  .validator((planos: Omit<PlanoComercial, "id">[]) => planos)
  .handler(async ({ data: planos }) => {
    await turso.execute("DELETE FROM planos_comerciais WHERE owner_id = 'default-owner'");
    for (const p of planos) {
      const id = generateId();
      const now = new Date().toISOString();
      await turso.execute({
        sql: `INSERT INTO planos_comerciais (id, owner_id, code, name, subtitle, variant, multi, tagline, price, setup, assessoria, combustivel_google, combustivel_meta, "order", is_default, custom_html, html_file_name, use_custom_html, doc, created_at, updated_at) VALUES (?, 'default-owner', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [id, p.code, p.name, p.subtitle, p.variant, p.multi ? 1 : 0, p.tagline, p.price, p.setup, p.assessoria, p.combustivelGoogle, p.combustivelMeta, p.order, p.isDefault ? 1 : 0, p.customHtml ?? null, p.htmlFileName ?? null, p.useCustomHtml ? 1 : 0, p.doc ? JSON.stringify(p.doc) : null, now, now],
      });
    }
  });
