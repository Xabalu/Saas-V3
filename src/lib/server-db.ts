import { createServerFn } from "@tanstack/react-start";
import type { InValue } from "@libsql/client";
import { turso } from "./turso";
import {
  generateId,
  safeJsonParse,
  rowToClient,
  rowToNiche,
  rowToPipelineColumn,
  rowToTemplate,
  rowToSlide,
  rowToPlanoComercial,
  slideInsertBatches,
} from "./server-db.helpers.server";
import {
  CreateClientInputSchema,
  UpdateClientInputSchema,
  CreateNicheInputSchema,
  UpdateNicheInputSchema,
  PipelineColumnSchema,
  CreateTemplateInputSchema,
  UpdateTemplateInputSchema,
  CreatePlanoInputSchema,
  UpdatePlanoInputSchema,
  SaveAiSettingsInputSchema,
  RunClassificationAiInputSchema,
} from "./schemas/api-contracts";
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
  type ClassificationData,
  type AiSettingsView,
} from "./db";
import {
  buildClassificationPrompt,
  buildWebSearchQueries,
  createInitialClassificationData,
  DEFAULT_NVIDIA_MODEL,
  type RunClassificationAiInput,
  type RunClassificationAuditInput,
  type RawAiResult,
} from "./classification";

// ---------------------------------------------------------------------------
// CLIENTS
/** Busca todos os clientes com histórico embutido (helper compartilhado
 *  entre getClients e o snapshot mensal — comportamento idêntico). */
async function queryAllClients(): Promise<Client[]> {
  try {
    try {
      await turso.execute("ALTER TABLE clients ADD COLUMN account_data TEXT;");
    } catch {}
    const rs = await turso.execute(
      `SELECT *, (SELECT json_group_array(json_object('id',id,'operator',operator,'action',action,'from_stage',from_stage,'to_stage',to_stage,'at',at,'delta',delta)) FROM client_history WHERE client_id = clients.id ORDER BY at DESC) as history FROM clients ORDER BY "order" ASC`
    );
    return rs.rows.map((r) => rowToClient(r as unknown as Record<string, unknown>));
  } catch (err) {
    console.error("Error in getClients:", err);
    return [];
  }
}

export const getClients = createServerFn({ method: "GET" }).handler(async () => {
  return queryAllClients();
});

export const getClient = createServerFn({ method: "GET" })
  .validator((id: string) => id)
  .handler(async ({ data: id }) => {
    try {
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
    } catch (err) {
      console.error("Error in getClient:", err);
      return null;
    }
  });

export const createClient = createServerFn({ method: "POST" })
  .validator((data: unknown) => CreateClientInputSchema.parse(data))
  .handler(async ({ data }) => {
    const id = generateId();
    const now = new Date().toISOString();
    await turso.execute({
      sql: `INSERT INTO clients (id, owner_id, name, company, whatsapp, email, cpf_cnpj, city, uf, stage, niche_id, "order", estimated_value, proposal_value, closed_value, revenue_type, lifecycle_stage, one_off_value, one_off_service, one_off_at, upsell_due_at, responsible, reason, account_data, created_at, updated_at)
            VALUES (?, 'default-owner', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        id, data.name, data.company ?? null, data.whatsapp ?? null, data.email ?? null, data.cpfCnpj ?? null,
        data.city ?? null, data.uf ?? null, data.stage, data.nicheId ? String(data.nicheId) : null, data.order,
        data.estimatedValue ?? 0, data.proposalValue ?? 0, data.closedValue ?? 0,
        data.revenueType ?? "recurring", data.lifecycleStage ?? "lead",
        data.oneOffValue ?? null, data.oneOffService ?? null,
        data.oneOffAt ? new Date(data.oneOffAt).toISOString() : null,
        data.upsellDueAt ? new Date(data.upsellDueAt).toISOString() : null,
        data.responsible ?? null, data.reason ?? null,
        data.accountData || data.reuniao1Date !== undefined || data.reuniao2Date !== undefined
          ? JSON.stringify({
              ...(data.accountData ?? {}),
              ...(data.reuniao1Date !== undefined ? { reuniao1Date: data.reuniao1Date } : {}),
              ...(data.reuniao2Date !== undefined ? { reuniao2Date: data.reuniao2Date } : {}),
            })
          : null,
        now, now,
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
  .validator((data: unknown) => UpdateClientInputSchema.parse(data))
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
    if (patch.nicheId !== undefined) { sets.push("niche_id = ?"); args.push(patch.nicheId ? String(patch.nicheId) : null); }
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
    // Datas de reunião são persistidas dentro de account_data (jsonb), pois a
    // tabela clients não possui colunas dedicadas. Quando o caller envia
    // reuniao1Date/reuniao2Date no topo do patch (ex.: dashboard), fazemos o
    // merge no account_data para que a gravação seja real e legível.
    const hasMeetingDatePatch = patch.reuniao1Date !== undefined || patch.reuniao2Date !== undefined;
    if (hasMeetingDatePatch) {
      let existingAccount: Record<string, unknown> = {};
      try {
        const cur = await turso.execute({ sql: "SELECT account_data FROM clients WHERE id = ?", args: [id] });
        const raw = cur.rows[0]?.account_data;
        if (raw) {
          const parsed = JSON.parse(String(raw));
          if (parsed && typeof parsed === "object") existingAccount = parsed as Record<string, unknown>;
        }
      } catch {}
      const merged: Record<string, unknown> = patch.accountData
        ? { ...(patch.accountData as unknown as Record<string, unknown>) }
        : { ...existingAccount };
      if (patch.reuniao1Date !== undefined) merged.reuniao1Date = patch.reuniao1Date;
      if (patch.reuniao2Date !== undefined) merged.reuniao2Date = patch.reuniao2Date;
      sets.push("account_data = ?");
      args.push(JSON.stringify(merged));
    } else if (patch.accountData !== undefined) {
      sets.push("account_data = ?");
      args.push(patch.accountData ? JSON.stringify(patch.accountData) : null);
    }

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
  try {
    const rs = await turso.execute("SELECT * FROM niches ORDER BY name ASC");
    return rs.rows.map((r) => rowToNiche(r as unknown as Record<string, unknown>));
  } catch (err) {
    console.error("Error in getNiches:", err);
    return [];
  }
});

export const createNiche = createServerFn({ method: "POST" })
  .validator((data: unknown) => CreateNicheInputSchema.parse(data))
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
  .validator((data: unknown) => UpdateNicheInputSchema.parse(data))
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
  try {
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
  } catch (err) {
    console.error("Error in getPipelineColumns:", err);
    return DEFAULT_COLUMNS.map((c) => ({ ...c, id: c.key }));
  }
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
  try {
    const rs = await turso.execute("SELECT * FROM templates ORDER BY created_at DESC");
    if (!rs.rows.length) return [] as Template[];
    const slidesRs = await turso.execute(
      'SELECT id, template_id, "index", title, body, width, height FROM template_slides ORDER BY "index" ASC'
    );
    const byTemplate = new Map<string, ReturnType<typeof rowToSlide>[]>();
    for (const s of slidesRs.rows) {
      const row = s as unknown as Record<string, unknown>;
      const key = String(row.template_id);
      const list = byTemplate.get(key) ?? [];
      list.push(rowToSlide(row));
      byTemplate.set(key, list);
    }
    return rs.rows.map((r) => {
      const row = r as unknown as Record<string, unknown>;
      const tpl = rowToTemplate(row);
      tpl.slides = byTemplate.get(String(row.id)) ?? [];
      return tpl;
    });
  } catch (err) {
    console.error("Error in getTemplates:", err);
    return [];
  }
});


export const getTemplate = createServerFn({ method: "GET" })
  .validator((id: string) => id)
  .handler(async ({ data: id }) => {
    try {
      const rs = await turso.execute({ sql: "SELECT * FROM templates WHERE id = ?", args: [id] });
      if (!rs.rows[0]) return null;
      const tpl = rowToTemplate(rs.rows[0] as unknown as Record<string, unknown>);
      const slidesRs = await turso.execute({ sql: 'SELECT * FROM template_slides WHERE template_id = ? ORDER BY "index" ASC', args: [id] });
      tpl.slides = slidesRs.rows.map((s) => rowToSlide(s as unknown as Record<string, unknown>));
      return tpl;
    } catch (err) {
      console.error("Error in getTemplate:", err);
      return null;
    }
  });

export const createTemplate = createServerFn({ method: "POST" })
  .validator((data: unknown) => CreateTemplateInputSchema.parse(data))
  .handler(async ({ data }) => {
    const id = generateId();
    const now = new Date().toISOString();
    await turso.execute({
      sql: `INSERT INTO templates (id, owner_id, type, name, source_file_name, is_default, question_insert_after_slide, created_at, updated_at) VALUES (?, 'default-owner', ?, ?, ?, ?, ?, ?, ?)`,
      args: [id, data.type, data.name, data.sourceFileName ?? null, data.isDefault ? 1 : 0, data.questionInsertAfterSlide, now, now],
    });
    for (const batch of slideInsertBatches(id, data.slides)) {
      await turso.batch(batch as never, "write");
    }

    return id;
  });

export const updateTemplate = createServerFn({ method: "POST" })
  .validator((data: unknown) => UpdateTemplateInputSchema.parse(data))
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
      for (const batch of slideInsertBatches(id, patch.slides)) {
        await turso.batch(batch as never, "write");
      }

    }
  });

export const deleteTemplate = createServerFn({ method: "POST" })
  .validator((id: string) => id)
  .handler(async ({ data: id }) => {
    await turso.execute({ sql: "DELETE FROM template_slides WHERE template_id = ?", args: [id] });
    await turso.execute({ sql: "DELETE FROM templates WHERE id = ?", args: [id] });
  });

export const saveTemplateSlidesChunk = createServerFn({ method: "POST" })
  .validator((data: { templateId: string; slides: Slide[]; isFirstChunk: boolean }) => data)
  .handler(async ({ data: { templateId, slides, isFirstChunk } }) => {
    if (isFirstChunk) {
      await turso.execute({ sql: "DELETE FROM template_slides WHERE template_id = ?", args: [templateId] });
    }
    if (slides && slides.length > 0) {
      for (const batch of slideInsertBatches(templateId, slides)) {
        await turso.batch(batch as never, "write");
      }
    }
  });

// ---------------------------------------------------------------------------
// PLANOS COMERCIAIS
// ---------------------------------------------------------------------------
async function ensurePlanosColumns() {
  const cols = [
    'ALTER TABLE planos_comerciais ADD COLUMN custom_html TEXT',
    'ALTER TABLE planos_comerciais ADD COLUMN html_file_name TEXT',
    'ALTER TABLE planos_comerciais ADD COLUMN use_custom_html INTEGER DEFAULT 0',
    'ALTER TABLE planos_comerciais ADD COLUMN doc TEXT',
  ];
  for (const sql of cols) {
    try { await turso.execute(sql); } catch {}
  }
}

export const getPlanosComerciais = createServerFn({ method: "GET" }).handler(async () => {
  try {
    await ensurePlanosColumns();
    let rs = await turso.execute('SELECT * FROM planos_comerciais ORDER BY "order" ASC');
    if (rs.rows.length === 0) {
      for (const p of DEFAULT_PLANOS_V3) {
        const id = generateId();
        const now = new Date().toISOString();
        await turso.execute({
          sql: `INSERT OR IGNORE INTO planos_comerciais (id, owner_id, code, name, subtitle, variant, multi, tagline, price, setup, assessoria, combustivel_google, combustivel_meta, "order", is_default, custom_html, html_file_name, use_custom_html, doc, created_at, updated_at) VALUES (?, 'default-owner', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          args: [id, p.code, p.name, p.subtitle, p.variant, p.multi ? 1 : 0, p.tagline, p.price, p.setup, p.assessoria, p.combustivelGoogle, p.combustivelMeta, p.order, p.isDefault ? 1 : 0, p.customHtml ?? null, p.htmlFileName ?? null, p.useCustomHtml ? 1 : 0, p.doc ? JSON.stringify(p.doc) : null, now, now],
        });
      }
      rs = await turso.execute('SELECT * FROM planos_comerciais ORDER BY "order" ASC');
    }
    return rs.rows.map((r) => rowToPlanoComercial(r as unknown as Record<string, unknown>));
  } catch (err) {
    console.error("Error in getPlanosComerciais:", err);
    return DEFAULT_PLANOS_V3.map((p, idx) => ({ ...p, id: `default-${idx}` }));
  }
});

export const createPlanoComercial = createServerFn({ method: "POST" })
  .validator((data: unknown) => CreatePlanoInputSchema.parse(data))
  .handler(async ({ data }) => {
    await ensurePlanosColumns();
    const id = data.id || generateId();
    const now = new Date().toISOString();
    await turso.execute({
      sql: `INSERT INTO planos_comerciais (id, owner_id, code, name, subtitle, variant, multi, tagline, price, setup, assessoria, combustivel_google, combustivel_meta, "order", is_default, custom_html, html_file_name, use_custom_html, doc, created_at, updated_at) VALUES (?, 'default-owner', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [id, data.code, data.name, data.subtitle, data.variant, data.multi ? 1 : 0, data.tagline, data.price, data.setup, data.assessoria, data.combustivelGoogle, data.combustivelMeta, data.order, data.isDefault ? 1 : 0, data.customHtml ?? null, data.htmlFileName ?? null, data.useCustomHtml ? 1 : 0, data.doc ? JSON.stringify(data.doc) : null, now, now],
    });
    return id;
  });

export const updatePlanoComercial = createServerFn({ method: "POST" })
  .validator((data: unknown) => UpdatePlanoInputSchema.parse(data))
  .handler(async ({ data: { id, patch } }) => {
    await ensurePlanosColumns();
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
    await ensurePlanosColumns();
    await turso.execute("DELETE FROM planos_comerciais WHERE owner_id = 'default-owner'");
    for (const p of planos) {
      const id = generateId();
      const now = new Date().toISOString();
      await turso.execute({
        sql: `INSERT OR REPLACE INTO planos_comerciais (id, owner_id, code, name, subtitle, variant, multi, tagline, price, setup, assessoria, combustivel_google, combustivel_meta, "order", is_default, custom_html, html_file_name, use_custom_html, doc, created_at, updated_at) VALUES (?, 'default-owner', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [id, p.code, p.name, p.subtitle, p.variant, p.multi ? 1 : 0, p.tagline, p.price, p.setup, p.assessoria, p.combustivelGoogle, p.combustivelMeta, p.order, p.isDefault ? 1 : 0, p.customHtml ?? null, p.htmlFileName ?? null, p.useCustomHtml ? 1 : 0, p.doc ? JSON.stringify(p.doc) : null, now, now],
      });
    }
  });

// ---------------------------------------------------------------------------
// SNAPSHOTS MENSAIS (KPIs históricos)
// Única migração nova do plano: tabela `monthly_snapshots`, criada de forma
// idempotente (CREATE TABLE IF NOT EXISTS) dentro de try/catch, no mesmo
// padrão de auto-migration usado para `account_data`.
// ---------------------------------------------------------------------------
const SNAPSHOT_DDL = `CREATE TABLE IF NOT EXISTS monthly_snapshots (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL DEFAULT 'default-owner',
  month_key TEXT NOT NULL,
  mrr REAL NOT NULL DEFAULT 0,
  active_count INTEGER NOT NULL DEFAULT 0,
  total_clients INTEGER NOT NULL DEFAULT 0,
  new_clients INTEGER NOT NULL DEFAULT 0,
  churned INTEGER NOT NULL DEFAULT 0,
  transactional_revenue REAL NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  UNIQUE (owner_id, month_key)
)`;

export interface MonthlySnapshot {
  id: string;
  monthKey: string;
  mrr: number;
  activeCount: number;
  totalClients: number;
  newClients: number;
  churned: number;
  transactionalRevenue: number;
  createdAt: number;
}

/** Captura o snapshot do mês (uma vez por month_key). Idempotente. */
export const ensureMonthlySnapshot = createServerFn({ method: "POST" })
  .validator((monthKey: string) => monthKey)
  .handler(async ({ data: monthKey }) => {
    try {
      await turso.execute(SNAPSHOT_DDL);
    } catch {}

    const existing = await turso.execute({
      sql: "SELECT id FROM monthly_snapshots WHERE owner_id = 'default-owner' AND month_key = ?",
      args: [monthKey],
    });
    if (existing.rows.length > 0) return { captured: false };

    const clients = await queryAllClients();
    const now = Date.now();

    // Mesma regra de MRR do dashboard: soma do closedValue dos ativos
    // com receita recorrente (revenueType !== "transactional").
    const mrr = clients
      .filter((c) => c.stage === "cliente" && c.revenueType !== "transactional")
      .reduce((s, c) => s + (c.closedValue ?? 0), 0);

    const activeCount = clients.filter((c) => c.stage === "cliente").length;
    const totalClients = clients.length;

    const [y, m] = monthKey.split("-").map(Number);
    const monthStart = new Date(y, m - 1, 1, 0, 0, 0, 0).getTime();
    const nextMonthStart = new Date(y, m, 1, 0, 0, 0, 0).getTime();

    const newClients = clients.filter((c) => {
      const at = c.createdAt ?? 0;
      return at >= monthStart && at < nextMonthStart;
    }).length;

    const transactionalRevenue = clients
      .filter((c) => c.revenueType === "transactional" && (c.oneOffAt ?? 0) >= monthStart && (c.oneOffAt ?? 0) < nextMonthStart)
      .reduce((s, c) => s + (c.oneOffValue ?? 0), 0);

    // Churn no mês: movimentos registrados com to_stage = proposta_recusada
    // ou que marcaram lifecycleStage = churned (clientes distintos).
    const churnedIds = new Set<string>();
    for (const c of clients) {
      for (const h of c.history ?? []) {
        if (h.at < monthStart || h.at >= nextMonthStart) continue;
        if (h.to === "proposta_recusada") churnedIds.add(String(c.id));
        if (h.delta?.lifecycleStage === "churned") churnedIds.add(String(c.id));
      }
    }

    // INSERT OR IGNORE: rede de segurança contra race (2 abas capturando o
    // mesmo mês ao mesmo tempo). O SELECT acima já evita o trabalho desnecessário.
    await turso.execute({
      sql: `INSERT OR IGNORE INTO monthly_snapshots (id, owner_id, month_key, mrr, active_count, total_clients, new_clients, churned, transactional_revenue, created_at)
            VALUES (?, 'default-owner', ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        generateId(), monthKey, mrr, activeCount, totalClients, newClients,
        churnedIds.size, transactionalRevenue, new Date(now).toISOString(),
      ],
    });

    return { captured: true };
  });

/** Lê todos os snapshots (ordenados por mês, decrescente). */
export const getMonthlySnapshots = createServerFn({ method: "GET" }).handler(async () => {
  try {
    await turso.execute(SNAPSHOT_DDL);
    const rs = await turso.execute({
      sql: "SELECT * FROM monthly_snapshots WHERE owner_id = 'default-owner' ORDER BY month_key DESC",
    });
    return rs.rows.map((r) => {
      const row = r as unknown as Record<string, unknown>;
      return {
        id: String(row.id),
        monthKey: String(row.month_key),
        mrr: Number(row.mrr ?? 0),
        activeCount: Number(row.active_count ?? 0),
        totalClients: Number(row.total_clients ?? 0),
        newClients: Number(row.new_clients ?? 0),
        churned: Number(row.churned ?? 0),
        transactionalRevenue: Number(row.transactional_revenue ?? 0),
        createdAt: new Date(String(row.created_at)).getTime(),
      } as MonthlySnapshot;
    });
  } catch (err) {
    console.error("Error in getMonthlySnapshots:", err);
    return [];
  }
});

// ---------------------------------------------------------------------------
// ANÁLISE E CLASSIFICAÇÃO DE CLIENTE + IA (NVIDIA NIM)
// ---------------------------------------------------------------------------
const CLASSIFICATION_DDL = `CREATE TABLE IF NOT EXISTS client_classifications (
  id         TEXT PRIMARY KEY,
  owner_id   TEXT NOT NULL DEFAULT 'default-owner',
  client_id  TEXT NOT NULL,
  data       TEXT NOT NULL,
  created_at TEXT NOT NULL
)`;

// NOTA: usamos uma tabela DEDICADA (ai_settings) para a chave NVIDIA.
// O banco saas-v3 já possui `app_settings` com outro schema (theme,
// privacy, operator_name, extras) usado pela configuração do app — não
// misturamos a chave de IA com ela para não colidir.
const AI_SETTINGS_DDL = `CREATE TABLE IF NOT EXISTS ai_settings (
  id         TEXT PRIMARY KEY,
  owner_id   TEXT NOT NULL DEFAULT 'default-owner',
  key        TEXT NOT NULL,
  value      TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE (owner_id, key)
)`;

/** Configurações de IA guardadas no banco: NVIDIA (chave+modelo) e Tavily
 *  (chave de busca web + toggle). Chaves NUNCA deixam o servidor. */
function readAiSettingsFromDb(): Promise<{
  apiKey: string;
  model: string;
  searchKey: string;
  webSearchEnabled: boolean;
}> {
  return (async () => {
    try {
      await turso.execute(AI_SETTINGS_DDL);
    } catch {}
    let apiKey = "";
    let model = DEFAULT_NVIDIA_MODEL;
    let searchKey = "";
    let webSearchEnabled = false;
    try {
      const rs = await turso.execute({
        sql: "SELECT key, value FROM ai_settings WHERE owner_id = 'default-owner' AND key IN ('nvidia_api_key', 'nvidia_model', 'tavily_api_key', 'web_search_enabled')",
      });
      for (const r of rs.rows) {
        const row = r as unknown as Record<string, unknown>;
        const key = String(row.key ?? "");
        const value = String(row.value ?? "").trim();
        if (key === "nvidia_api_key") apiKey = value;
        else if (key === "nvidia_model") {
          if (value) model = value;
        } else if (key === "tavily_api_key") searchKey = value;
        else if (key === "web_search_enabled") webSearchEnabled = value === "1" || value === "true";
      }
    } catch (err) {
      console.error("Erro ao ler ai_settings:", err);
    }
    return { apiKey, model, searchKey, webSearchEnabled };
  })();
}

/** Só devolve flags + modelo. Chaves (NVIDIA e Tavily) NUNCA saem do servidor. */
export const getAiSettings = createServerFn({ method: "GET" }).handler(async () => {
  const out: AiSettingsView = {
    hasKey: false,
    model: DEFAULT_NVIDIA_MODEL,
    hasSearchKey: false,
    webSearchEnabled: false,
  };
  try {
    const { apiKey, model, searchKey, webSearchEnabled } = await readAiSettingsFromDb();
    out.hasKey = Boolean(apiKey);
    out.model = model;
    out.hasSearchKey = Boolean(searchKey);
    // Busca web só faz sentido se houver chave Tavily (mesmo que o toggle esteja off até o usuário ativar).
    out.webSearchEnabled = webSearchEnabled;
  } catch (err) {
    console.error("Error in getAiSettings:", err);
  }
  return out;
});

export interface SaveAiSettingsInput {
  apiKey: string;
  model: string;
  searchKey?: string;
  webSearchEnabled?: boolean;
}

/** Grava NVIDIA + Tavily. Chaves vazias = mantém as atuais (nunca sobrescreve / não vaza). */
export const saveAiSettings = createServerFn({ method: "POST" })
  .validator((input: unknown) => SaveAiSettingsInputSchema.parse(input))
  .handler(async ({ data: { apiKey, model, searchKey, webSearchEnabled } }) => {
    try {
      await turso.execute(AI_SETTINGS_DDL);
    } catch {}
    const now = new Date().toISOString();
    const upsert = async (key: string, value: string) => {
      const existing = await turso.execute({
        sql: "SELECT id FROM ai_settings WHERE owner_id = 'default-owner' AND key = ?",
        args: [key],
      });
      if (existing.rows.length > 0) {
        await turso.execute({
          sql: "UPDATE ai_settings SET value = ?, updated_at = ? WHERE owner_id = 'default-owner' AND key = ?",
          args: [value, now, key],
        });
      } else {
        await turso.execute({
          sql: `INSERT INTO ai_settings (id, owner_id, key, value, created_at, updated_at)
                VALUES (?, 'default-owner', ?, ?, ?, ?)`,
          args: [generateId(), key, value, now, now],
        });
      }
    };
    if (String(apiKey ?? "").trim()) await upsert("nvidia_api_key", String(apiKey).trim());
    await upsert("nvidia_model", String(model ?? "").trim() || DEFAULT_NVIDIA_MODEL);
    if (String(searchKey ?? "").trim()) await upsert("tavily_api_key", String(searchKey).trim());
    // web_search_enabled: o front só manda "true" se a chave Tavily já existir
    // (salva ou digitada). Aqui apenas registramos o estado vindo do cliente.
    await upsert("web_search_enabled", String(Boolean(webSearchEnabled) ? "1" : "0"));
    return { saved: true };
  });

/** Todos os snapshots de classificação de um cliente, do mais recente pro mais antigo. */
export const getClassificationsByClient = createServerFn({ method: "GET" })
  .validator((clientId: string) => clientId)
  .handler(async ({ data: clientId }) => {
    try {
      await turso.execute(CLASSIFICATION_DDL);
    } catch {}
    try {
      const rs = await turso.execute({
        sql: "SELECT * FROM client_classifications WHERE owner_id = 'default-owner' AND client_id = ? ORDER BY created_at DESC",
        args: [clientId],
      });
      return rs.rows.map((r) => {
        const row = r as unknown as Record<string, unknown>;
        return {
          id: String(row.id),
          clientId: String(row.client_id),
          data: safeJsonParse<ClassificationData>(row.data, createInitialClassificationData()),
          createdAt: new Date(String(row.created_at)).getTime(),
        };
      });
    } catch (err) {
      console.error("Error in getClassificationsByClient:", err);
      return [];
    }
  });

/** Grava um snapshot da análise (data já deve vir com scores recomputados). */
export const saveClassificationSnapshot = createServerFn({ method: "POST" })
  .validator((input: { clientId: string; data: ClassificationData }) => input)
  .handler(async ({ data: { clientId, data } }) => {
    try {
      await turso.execute(CLASSIFICATION_DDL);
    } catch {}
    const id = generateId();
    const now = new Date().toISOString();
    await turso.execute({
      sql: `INSERT INTO client_classifications (id, owner_id, client_id, data, created_at)
            VALUES (?, 'default-owner', ?, ?, ?)`,
      args: [id, clientId, JSON.stringify(data), now],
    });
    return id;
  });

export interface RunAiResult extends RawAiResult {}

/** Chama o NVIDIA NIM em modo "auto" (a IA pesquisa) ou "manual" (URLs fornecidas). */
export const runClassificationAi = createServerFn({ method: "POST" })
  .validator((input: RunClassificationAiInput) => input)
  .handler(async ({ data: input }) => {
    const { apiKey, model } = await readAiSettingsFromDb();
    if (!apiKey) {
      throw new Error("Chave NVIDIA NIM não configurada. Vá em Configurações → IA / Classificação.");
    }

    const res = await fetch("https://integrate.api.nvidia.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        // A chave fica só no header; NUNCA é logada, ecoada em erro ou devolvida ao cliente.
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.2,
        max_tokens: 8000,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "Você é um Analista BI Sênior. Responda APENAS com JSON válido, sem markdown, sem crases. " +
              "Use strings vazias para campos desconhecidos e a escala 0|2|3 para scores.",
          },
          { role: "user", content: buildClassificationPrompt(input) },
        ],
      }),
    });

    if (!res.ok) {
      const status = res.status;
      let detail = "";
      try {
        const errBody = (await res.json()) as { error?: { message?: string } | string; message?: string };
        const msg = typeof errBody.error === "string" ? errBody.error : errBody.error?.message ?? errBody.message ?? "";
        if (msg) detail = ` — ${msg}`;
      } catch {}
      throw new Error(`NVIDIA NIM retornou HTTP ${status}${detail}. Verifique a chave/modelo em Configurações → IA / Classificação.`);
    }

    const payload = (await res.json()) as {
      choices?: { message?: { content?: string }; finish_reason?: string }[];
    };
    // FINISH_REASON guard (B-01): se a IA parou por limite de tokens, o JSON pode
    // parecer válido mas vir truncado → sucesso falso. NUNCA aceitar silenciosamente.
    const finish = payload.choices?.[0]?.finish_reason;
    if (finish === "length") {
      throw new Error(
        "A IA atingiu o limite de resposta (resultado incompleto). Tente novamente ou reduza o escopo (ex.: menos concorrentes).",
      );
    }
    // content pode vir como string ou (em alguns modelos) vir aninhado. Pegamos o primeiro.
    let content = payload.choices?.[0]?.message?.content ?? "";
    if (typeof content !== "string") content = String(content ?? "");
    if (!content.trim()) {
      throw new Error("A IA não retornou conteúdo (resposta vazia). Tente novamente ou ajuste o prompt.");
    }
    // Alguns modelos envolvem o JSON em bloco de código ou texto extra: extraímos o
    // primeiro {... ...} balanceado para恢复正常 robustez no parse.
    const fence = content.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "").trim();
    const candidate = extractJsonObject(fence);
    let parsed: RawAiResult;
    try {
      parsed = JSON.parse(candidate) as RawAiResult;
    } catch (e) {
      const why = e instanceof Error ? e.message : String(e);
      throw new Error(`Não foi possível interpretar o JSON da IA (${why}). Tente novamente.`);
    }
    return parsed;
  });

/** ETAPA 2 — auditoria markdown isolada. Prompt curto, orçamento folgado, uma
 *  única chamada que só escreve texto. Chamada pelo front depois da etapa 1. */
export const runClassificationAudit = createServerFn({ method: "POST" })
  .validator((input: RunClassificationAuditInput) => input)
  .handler(async ({ data }) => {
    const { apiKey, model } = await readAiSettingsFromDb();
    if (!apiKey) {
      throw new Error("Chave NVIDIA NIM não configurada. Vá em Configurações → IA / Classificação.");
    }

    const res = await fetch("https://integrate.api.nvidia.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.5,
        max_tokens: 2500,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "Você é um Analista BI Sênior. Responda APENAS com JSON válido, no formato {\"content\":\"<markdown>\"}. " +
              "Sem markdown fora do objeto, sem crases.",
          },
          {
            role: "user",
            content:
              `Gere a AUDITORIA (em markdown) do negócio "${data.businessName}"` +
              `${data.cnpj ? ` (CNPJ ${data.cnpj})` : ""}, em ${data.city}/${data.uf}.` +
              `\n\nResumo da presença digital:\n${data.platformsSummary}` +
              `${data.competitors?.trim() ? `\n\nConcorrentes próximos encontrados:\n${data.competitors}` : ""}` +
              `\n\nFormato obrigatório:\n## Pontos Fortes\n- ...\n## Pontos Fracos\n- ...\n## Recomendações\n- ...`,
          },
        ],
      }),
    });

    if (!res.ok) {
      const status = res.status;
      let detail = "";
      try {
        const errBody = (await res.json()) as { error?: { message?: string } | string; message?: string };
        const msg = typeof errBody.error === "string" ? errBody.error : errBody.error?.message ?? errBody.message ?? "";
        if (msg) detail = ` — ${msg}`;
      } catch {}
      throw new Error(`NVIDIA NIM retornou HTTP ${status}${detail}. Verifique a chave/modelo em Configurações → IA / Classificação.`);
    }

    const payload = (await res.json()) as {
      choices?: { message?: { content?: string } }[];
    };
    let content = payload.choices?.[0]?.message?.content ?? "";
    if (typeof content !== "string") content = String(content ?? "");
    if (!content.trim()) throw new Error("A IA não retornou a auditoria (resposta vazia). Tente novamente.");

    // Extrai o objeto JSON { content } (com ou sem fence/texto extra).
    const fence = content.replace(/^```(?:json)?\s*/i, "").replace(/```\s*$/i, "").trim();
    const candidate = extractJsonObject(fence);
    let contentText = "";
    try {
      const parsed = JSON.parse(candidate) as { content?: string };
      contentText = (parsed.content ?? "").trim();
    } catch (e) {
      const why = e instanceof Error ? e.message : String(e);
      throw new Error(`Não foi possível interpretar o JSON da auditoria (${why}). Tente novamente.`);
    }
    if (!contentText) throw new Error("A IA retornou uma auditoria vazia. Tente novamente.");

    return { content: contentText };
  });

export interface WebEvidenceResult {
  evidence: string;
  queriesRun: number;
  /** true quando a Tavily respondeu erro (ex.: 429/401) em todas as queries. */
  searchFailed: boolean;
}

/** PASSO 0 — coleta evidência real do cliente na web via Tavily ANTES da IA
 *  classificar. Tolerante: se não houver chave/toggle, ou se a Tavily falhar,
 *  retorna evidence vazio para o fluxo cair graciosamente no caminho sem web.
 *  A chave Tavily NUNCA é logada/ecoada. */
export const fetchWebEvidence = createServerFn({ method: "POST" })
  .validator((input: RunClassificationAiInput) => input)
  .handler(async ({ data }): Promise<WebEvidenceResult> => {
    const { searchKey, webSearchEnabled } = await readAiSettingsFromDb();
    if (!searchKey || !webSearchEnabled) {
      return { evidence: "", queriesRun: 0, searchFailed: false };
    }

    const queries = buildWebSearchQueries(data);
    if (queries.length === 0) {
      return { evidence: "", queriesRun: 0, searchFailed: false };
    }

    const blocks: string[] = [];
    let queriesRun = 0;
    let anyHttpError = false;

    for (const q of queries) {
      try {
        const res = await fetch("https://api.tavily.com/search", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${searchKey}`,
          },
          body: JSON.stringify({
            query: q,
            max_results: 5,
            search_depth: "basic",
            include_answer: true,
          }),
        });
        if (!res.ok) {
          if (res.status === 401 || res.status === 429) anyHttpError = true;
          continue; // falha individual → pula, segue pras demais
        }
        const body = (await res.json()) as {
          answer?: string;
          results?: { title?: string; url?: string; content?: string }[];
        };
        queriesRun++;
        const lines: string[] = [`### Query: "${q}"`];
        const ans = (body.answer ?? "").trim();
        if (ans) lines.push(`Resposta-Tavily: ${ans.slice(0, 800)}`);
        (body.results ?? []).slice(0, 5).forEach((r, i) => {
          const snippet = (r.content ?? "").replace(/\s+/g, " ").trim().slice(0, 500);
          lines.push(`${i + 1}. ${(r.title ?? "").trim()} — ${(r.url ?? "").trim()}`);
          if (snippet) lines.push(`   ${snippet}`);
        });
        blocks.push(lines.join("\n"));
      } catch {
        // rede/parse — pula
      }
    }

    if (blocks.length === 0 && anyHttpError) {
      // Tavily indisponível (401/429 em tudo) → sinaliza p/ o front mostrar banner.
      return { evidence: "", queriesRun: 0, searchFailed: true };
    }

    return { evidence: blocks.join("\n\n"), queriesRun, searchFailed: false };
  });

/** Extrai o primeiro objeto JSON {...} balanceado de uma string. Se não houver
 *  chaves, retorna a string limpa (deixa JSON.parse falhar com mensagem útil). */
function extractJsonObject(raw: string): string {
  const start = raw.indexOf("{");
  if (start === -1) return raw;
  let depth = 0;
  for (let i = start; i < raw.length; i++) {
    const ch = raw[i];
    if (ch === "{") depth++;
    else if (ch === "}") {
      depth--;
      if (depth === 0) return raw.slice(start, i + 1);
    }
  }
  // Fechamento incompleto (IA truncou): fecha o quanto dá.
  return raw.slice(start);
}

