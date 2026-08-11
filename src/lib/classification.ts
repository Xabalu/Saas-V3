import type {
  ClassificationData,
  ClassificationScores,
  PlatformExists,
  PlatformKey,
  PlatformData,
  QuestionAnswer,
} from "./db";

// ---------------------------------------------------------------------------
// Análise e Classificação de Cliente — helpers PUROS (cliente + servidor)
// ---------------------------------------------------------------------------
// Este módulo NÃO importa nada de react/server/hooks (apenas `import type`
// de ReactNode e db.ts, apagado na compilação). É seguro ser importado pelo
// bundle do servidor (buildClassificationPrompt) e pelo cliente (formatContent).

export const PLATFORM_KEYS: PlatformKey[] = [
  "gmn",
  "facebook",
  "instagram",
  "site",
  "waze",
  "linkedin",
  "tiktok",
];

export const PLATFORM_LABELS: Record<PlatformKey, string> = {
  gmn: "Google Meu Negócio",
  facebook: "Facebook",
  instagram: "Instagram",
  site: "Site",
  waze: "Waze",
  linkedin: "LinkedIn",
  tiktok: "TikTok",
};

export interface PlatformQuestion {
  id: string;
  title: string;
}

// ---------------------------------------------------------------------------
// Perguntas por plataforma — IDs fixos do contrato da IA.
// Os "…" da doc Florence foram expandidos com títulos coerentes (ASSUNÇÃO:
// esses IDs intermediários são editáveis aqui sem afetar o resto do fluxo).
// ---------------------------------------------------------------------------
export const PLATFORM_QUESTIONS: Record<PlatformKey, PlatformQuestion[]> = {
  gmn: [
    { id: "gmn-nap", title: "Ficha NAP (Nome, endereço e telefone) consistente" },
    { id: "gmn-info", title: "Informações completas e categorias corretas" },
    { id: "gmn-photos", title: "Fotos de qualidade (fachada, interior, produtos)" },
    { id: "gmn-reviews", title: "Avaliações: quantidade, nota e respostas" },
    { id: "gmn-posts", title: "Publicações/atualizações recentes" },
    { id: "gmn-contact", title: "Canais de contato e horário de funcionamento" },
    { id: "gmn-description", title: "Descrição otimizada com palavras-chave" },
    { id: "gmn-verified", title: "Perfil verificado e atributos do negócio" },
  ],
  facebook: [
    { id: "fb-about", title: 'Informações "Sobre" completas' },
    { id: "fb-photos", title: "Fotos de capa e perfil com identidade visual" },
    { id: "fb-posts", title: "Publicações com frequência e engajamento" },
    { id: "fb-call", title: "Botão de chamada/ação configurado" },
    { id: "fb-reviews", title: "Avaliações e respostas a avaliações" },
  ],
  instagram: [
    { id: "ig-profile", title: "Bio otimizada com CTA e contato" },
    { id: "ig-photos", title: "Feed com qualidade e identidade visual" },
    { id: "ig-stories", title: "Stories e destaques atualizados" },
    { id: "ig-reels", title: "Reels ou vídeos recentes" },
    { id: "ig-contact", title: "Botões de contato e localização" },
  ],
  site: [
    { id: "site-responsive", title: "Site responsivo (celular e desktop)" },
    { id: "site-speed", title: "Velocidade de carregamento" },
    { id: "site-seo", title: "SEO básico (título, descrição, meta)" },
    { id: "site-cta", title: "Chamadas para ação e captura de contato" },
    { id: "site-content", title: "Conteúdo atualizado e relevante" },
  ],
  waze: [
    { id: "waze-pin", title: "Pin do estabelecimento no Waze" },
    { id: "waze-address", title: "Endereço correto no Waze" },
    { id: "waze-name", title: "Nome consistente com o Google Meu Negócio" },
  ],
  linkedin: [
    { id: "linkedin-page", title: "Página da empresa criada" },
    { id: "linkedin-about", title: "Descrição e informações completas" },
    { id: "linkedin-posts", title: "Publicações e engajamento da equipe" },
  ],
  tiktok: [
    { id: "tiktok-bio", title: "Bio com link e identidade" },
    { id: "tiktok-videos", title: "Vídeos recentes e engajamento" },
    { id: "tiktok-brand", title: "Identidade visual consistente" },
  ],
};

// ---------------------------------------------------------------------------
// Scores — B3 centralizado: TODAS as plataformas zeram quando exists !== 'true'
// ---------------------------------------------------------------------------
export function calcPlatformScore(
  platform: PlatformData | undefined,
  questions: PlatformQuestion[],
): number {
  if (!platform || platform.exists !== "true") return 0; // B3
  const qs = questions?.length ?? 0;
  if (!qs) return 0;
  const answers = platform.answers ?? {};
  const sum = questions.reduce((acc, q) => {
    const a = answers[q.id];
    return acc + (a && typeof a.score === "number" ? a.score : 0);
  }, 0);
  return Math.round((sum / (qs * 3)) * 100);
}

/** Média aritmética dos scores das plataformas ATIVAS (exists === 'true'). */
export function calcGlobalScore(platforms: Record<PlatformKey, PlatformData>): number {
  const active = PLATFORM_KEYS.filter((k) => platforms[k]?.exists === "true");
  if (active.length === 0) return 0;
  const sum = active.reduce(
    (acc, k) => acc + calcPlatformScore(platforms[k], PLATFORM_QUESTIONS[k]),
    0,
  );
  return Math.round(sum / active.length);
}

export function emptyScores(): ClassificationScores {
  return {
    gmn: 0,
    facebook: 0,
    instagram: 0,
    site: 0,
    waze: 0,
    linkedin: 0,
    tiktok: 0,
    total: 0,
  };
}

export function recomputeScores(data: ClassificationData): ClassificationData {
  const per = PLATFORM_KEYS.map(
    (k) => [k, calcPlatformScore(data.platforms[k], PLATFORM_QUESTIONS[k])] as const,
  );
  return {
    ...data,
    platforms: { ...data.platforms },
    scores: {
      ...(Object.fromEntries(per) as Record<PlatformKey, number>),
      total: calcGlobalScore(data.platforms),
    },
  };
}

// ---------------------------------------------------------------------------
// Estado inicial compartilhado (B9 — um único factory para tudo)
// ---------------------------------------------------------------------------
export function createInitialClassificationData(
  overrides?: Partial<ClassificationData>,
): ClassificationData {
  const platforms = PLATFORM_KEYS.reduce((acc, k) => {
    acc[k] = {
      exists: "",
      answers: PLATFORM_QUESTIONS[k].reduce(
        (qa, q) => {
          qa[q.id] = { score: 0 };
          return qa;
        },
        {} as Record<string, QuestionAnswer>,
      ),
    };
    return acc;
  }, {} as Record<PlatformKey, PlatformData>);

  const { platforms: overridePlatforms, ...restOverrides } = overrides ?? {};

  return {
    clientInfo: {
      clientName: "",
      establishmentName: "",
      researchDate: new Date().toISOString().slice(0, 10),
    },
    platforms: { ...platforms, ...(overridePlatforms ?? {}) },
    scores: emptyScores(),
    ...restOverrides,
  };
}

// ---------------------------------------------------------------------------
// Merge da IA preservando dados manuais (B2 — nunca sobrescrever o que o
// usuário tocou: exists preenchido ou qualquer resposta com score > 0).
// ---------------------------------------------------------------------------
export function mergePlatformsOnAi(
  current: Record<PlatformKey, PlatformData>,
  ai: Partial<Record<PlatformKey, PlatformData>> | undefined,
): Record<PlatformKey, PlatformData> {
  const next = { ...current };
  if (!ai) return next;
  for (const k of PLATFORM_KEYS) {
    const aiP = ai[k];
    if (!aiP) continue; // IA não retornou a plataforma → preserva o que há
    const cur = next[k] ?? { exists: "" as PlatformExists, answers: {} };
    const userTouched =
      cur.exists !== "" ||
      Object.values(cur.answers ?? {}).some((a) => (a?.score ?? 0) > 0);
    if (userTouched) continue; // usuário mexeu → NÃO sobrescreve
    next[k] = {
      exists: aiP.exists ?? cur.exists,
      answers: aiP.answers ?? cur.answers,
      targetUrl: aiP.targetUrl ?? cur.targetUrl,
    };
  }
  return next;
}

// ---------------------------------------------------------------------------
// Normalização do retorno da IA (mapeia email/empresa/nicho/telefone — B5/B6)
// ---------------------------------------------------------------------------
export interface RawAiResult {
  clientInfo?: {
    businessName?: string;
    company?: string;
    cnpj?: string;
    mainCategory?: string;
    address?: string;
    phone?: string;
    whatsapp?: string;
    email?: string;
    website?: string;
    city?: string;
    uf?: string;
  };
  platforms?: Partial<Record<PlatformKey, PlatformData>>;
  aiAudit?: { content?: string; date?: string };
  /** Concorrentes sugeridos pela IA (até 3) próximos da empresa. */
  competitors?: RawCompetitor[];
}

export interface RawCompetitor {
  name?: string;
  businessName?: string;
  cnpj?: string;
  address?: string;
  phone?: string;
  whatsapp?: string;
  email?: string;
  website?: string;
  city?: string;
  uf?: string;
  distanceKm?: number;
  platforms?: Partial<Record<PlatformKey, PlatformData>>;
  aiAudit?: { content?: string; date?: string };
}


/** Converte { businessName→establishmentName, email→email, mainCategory→niche display, ... }. */
export function normalizeAiResult(
  base: ClassificationData,
  raw: RawAiResult,
): ClassificationData {
  const ci = raw.clientInfo ?? {};
  const aiAuditContent = (raw.aiAudit?.content ?? "").trim();
  const nowIso = new Date().toISOString();
  const merged: ClassificationData = {
    ...base,
    clientInfo: {
      ...base.clientInfo,
      establishmentName: (ci.businessName ?? base.clientInfo.establishmentName ?? "").trim(),
      company: ci.company?.trim() || base.clientInfo.company,
      niche: ci.mainCategory?.trim() || base.clientInfo.niche,
      email: (ci.email ?? base.clientInfo.email ?? "").trim(), // B5
      whatsapp: ci.whatsapp?.trim() || ci.phone?.trim() || base.clientInfo.whatsapp,
      telefone: ci.phone?.trim() || base.clientInfo.telefone,
      // Mantém o CNPJ com máscara amigável; se a IA retornar só dígitos, preserva os dígitos.
      cnpj: (ci.cnpj ?? base.clientInfo.cnpj ?? "").replace(/\D/g, "") || (ci.cnpj ?? ""),
      city: ci.city?.trim() || base.clientInfo.city,
      uf: (ci.uf ?? base.clientInfo.uf ?? "").trim().toUpperCase(),
      address: ci.address?.trim() || base.clientInfo.address,
      targetUrl: ci.website?.trim() || base.clientInfo.targetUrl,
    },
    platforms: mergePlatformsOnAi(base.platforms, raw.platforms), // B2
    aiAudit: {
      content: aiAuditContent || base.aiAudit?.content || "",
      date: raw.aiAudit?.date ?? (aiAuditContent ? nowIso : base.aiAudit?.date ?? ""),
    },
  };
  return recomputeScores(merged);
}

/** Normaliza um concorrente retornado pela IA para um ClassificationData "vazio"
 *  preenchido com os dados daquele concorrente (preservando o score zerado onde
 *  a IA não informou nada). Reaproveita o mesmíssimo caminho de normalização. */
export function normalizeCompetitor(raw: RawCompetitor): ClassificationData {
  const base = createInitialClassificationData();
  return normalizeAiResult(base, {
    clientInfo: {
      businessName: raw.businessName ?? raw.name,
      company: raw.businessName ?? raw.name,
      cnpj: raw.cnpj,
      mainCategory: undefined,
      address: raw.address,
      phone: raw.phone,
      whatsapp: raw.whatsapp,
      email: raw.email,
      website: raw.website,
      city: raw.city,
      uf: raw.uf,
    },
    platforms: raw.platforms,
    aiAudit: raw.aiAudit,
  });
}

// ---------------------------------------------------------------------------
// Prompt builder (server-side) — enumera os IDs REAIS das perguntas
// ---------------------------------------------------------------------------
export const DEFAULT_NVIDIA_MODEL = "nvidia/llama-3.1-nemotron-70b-instruct";

export const NVIDIA_MODELS = [
  {
    value: DEFAULT_NVIDIA_MODEL,
    label: "Llama 3.1 Nemotron 70B Instruct",
  },
  {
    value: "nvidia/llama-3.3-nemotron-super-49b-v1",
    label: "Llama 3.3 Nemotron Super 49B",
  },
];

export interface RunClassificationAiInput {
  mode: "auto" | "manual";
  /** Modo auto (busca pela IA): CNPJ é OBRIGATÓRIO. */
  businessName?: string;
  cnpj?: string;
  websiteUrl?: string;
  /** Filtro geográfico obrigatório no modo auto: limita a busca. */
  uf?: string;
  city?: string;
  /** raio em km para a busca de concorrentes (default 3). */
  competitorRadiusKm?: number;
  /** Modo manual: URLs fornecidas pelo usuário (até 7). */
  urls?: string[];
  /** Evidência real coletada na web (Tavily) — injetada no prompt para a IA
   *  classificar com base em fatos, não em invenção. Empty = sem web. */
  webEvidence?: string;
}

/** Monta as queries de busca web (Tavily) para coletar evidência real do
 *  cliente ANTES da classificação. Só o cliente principal (sem concorrentes).
 *  Filtra partes vazias e deduplica. Return vazio se não houver como buscar. */
export function buildWebSearchQueries(input: RunClassificationAiInput): string[] {
  const qs: string[] = [];
  if (input.mode === "auto") {
    const cnpj = input.cnpj?.trim();
    const name = input.businessName?.trim();
    const loc = [input.city?.trim(), input.uf?.trim()].filter(Boolean).join("/");
    const ident = [cnpj, name].filter(Boolean).join(" ");
    const base = [name, cnpj].filter(Boolean).join(" ") || ident || loc;
    // Identidade
    if (ident) qs.push(ident + (loc ? ` ${loc}` : ""));
    if (cnpj) {
      qs.push(`CNPJ ${cnpj} ${name ?? ""} Google Meu Negócio`.trim());
    }
    // Por plataforma (só quando temos nome ou CNPJ para ancorar)
    if (base && base !== ident) {
      qs.push(`${base} Google Meu Negócio`);
    }
    if (name && loc) {
      qs.push(`${name} ${loc} Instagram`);
      qs.push(`Facebook ${name} ${loc}`);
      qs.push(`${name} ${loc} LinkedIn`);
      qs.push(`${name} ${loc} TikTok`);
    }
    if (input.websiteUrl?.trim()) {
      qs.push(`${input.websiteUrl.trim()} site oficial`);
    }
  } else {
    // Manual: o usuário já deu as URLs — buscamos contexto/identidade por elas.
    const urls = (input.urls ?? []).filter(Boolean);
    for (const u of urls) qs.push(`${u} presença digital`);
    const idName = input.businessName?.trim();
    const idCnpj = input.cnpj?.trim();
    if (urls.length > 0 && (idName || idCnpj)) {
      qs.push(`empresa ${idName ?? ""} CNPJ ${idCnpj ?? ""}`.trim());
    }
  }
  // Remove vazios/duplicados e limita a 8.
  const seen = new Set<string>();
  const out: string[] = [];
  for (const q of qs) {
    const clean = q.replace(/\s+/g, " ").trim();
    if (!clean || seen.has(clean)) continue;
    seen.add(clean);
    out.push(clean);
    if (out.length >= 8) break;
  }
  return out;
}

/** Entrada da ETAPA 2 (auditoria markdown isolada) — a IA só escreve o texto,
 *  sem plataformas/JSON grande. Recebe um resumo já pronto do front. */
export interface RunClassificationAuditInput {
  businessName: string;
  cnpj?: string;
  city: string;
  uf: string;
  /** ex.: "Google Meu Negócio: Sim (score 67) · Instagram: Não · Site: Sim…" */
  platformsSummary: string;
  /** ex.: "- Conc. A (São Paulo/SP, ~2km) · - Conc. B (São Paulo/SP)" */
  competitors?: string;
}

export function buildClassificationPrompt(input: RunClassificationAiInput): string {
  const radius = input.competitorRadiusKm ?? 3;

  const sources =
    input.mode === "auto"
      ? [
          `DADOS DE ENTRADA (busca automática):`,
          `- CNPJ (EXATO, obrigatório): ${input.cnpj ?? ""}`,
          `- UF (contexto geográfico OBRIGATÓRIO): ${input.uf ?? ""}`,
          `- Cidade (contexto geográfico OBRIGATÓRIO): ${input.city ?? ""}`,
          `- Nome do negócio (opcional, se informativo): ${input.businessName ?? ""}`,
          `- Website (opcional, se informativo): ${input.websiteUrl ?? ""}`,
        ].join("\n")
      : [
          `FONTES FORNECIDAS PELO USUÁRIO (analise SOMENTE estas URLs):`,
          ...(input.urls ?? []).filter(Boolean),
        ].join("\n");

  const perPlatform = PLATFORM_KEYS.map((k) => {
    const ids = PLATFORM_QUESTIONS[k]
      .map(
        (q) =>
          `      "${q.id}": { "score": 0, "critical": "", "constructive": "" }`,
      )
      .join(",\n");
    return `    "${k}": {\n      "exists": "true" | "false",\n      "targetUrl": "",\n      "answers": {\n${ids}\n      }\n    }`;
  }).join(",\n");

  // Mesma estrutura para o array de concorrentes — versão LEVE: só exists + scores,
  // sem critical/constructive por pergunta. Cut the output budget ~70% para caber
  // no max_tokens sem truncar (concorrentes não renderizam auditoria markdown na UI).
  const competitorPlatformSchema = PLATFORM_KEYS.map((k) => {
    const ids = PLATFORM_QUESTIONS[k]
      .map((q) => `        "${q.id}": { "score": 0 }`)
      .join(",\n");
    return `      "${k}": {\n        "exists": "true" | "false",\n        "answers": {\n${ids}\n        }\n      }`;
  }).join(",\n");

  const evidence = input.webEvidence?.trim();
  const evidenceBlock = evidence
    ? [`EVIDÊNCIA COLETADA NA WEB (fatos reais; use SOMENTE o que está aqui):`, evidence].join("\n")
    : `EVIDÊNCIA COLETADA NA WEB: (nenhuma — classifique com base nas fontes acima e marque exists="false" onde não houver evidência).`;

  return [
    `Você é o Dr. Marcus Silva, Analista de BI Sênior. Audite a presença digital do estabelecimento.`,
    sources,
    ``,
    evidenceBlock,
    ``,
    `⚠️ REGRAS ANTI-ALUCINAÇÃO (CRÍTICO):`,
    `- NUNCA use outra empresa que NÃO seja a EXATA do CNPJ informado.`,
    `- Se existirem empresas com nomes/CNPJs parecidos em outras regiões, IGNORE-as: o resultado deve ser somente da empresa daquele CNPJ NAQUELA UF/cidade.`,
    `- O UF e a CIDADE delimitam a busca. Se não houver evidência, marque exists="false" e score=0 — NÃO invente dados.`,
    `- Se você não encontrar uma informação (email, site, etc.), use string vazia. NÃO chute.`,
    ``,
    ...(input.mode === "auto"
      ? [
          `CONCORRENTES: liste ATÉ 3 concorrentes da MESMA empresa (mesmo nicho) que estejam a no MÁXIMO ${radius} km da localização informada (${input.city ?? ""}/${input.uf ?? ""}).`,
          `Se não houver concorrentes nesse raio, use os da mesma cidade. Se ainda assim não houver, retorne o array vazio.`,
          `Para cada concorrente, informe também "distanceKm" (distância aproximada em km da empresa principal).`,
        ]
      : [
          `CONCORRENTES: se nas URLs/dados fornecidos você identificar outras EMPRESAS da MESMA empresa (mesmo nicho), liste ATÉ 3 delas; se não houver evidência, retorne o array vazio. NÃO invente concorrentes.`,
        ]),
    ``,
    `Responda SOMENTE com JSON válido (sem markdown, sem crases) EXATAMENTE neste formato:`,
    `{`,
    `  "clientInfo": { "businessName": "", "company": "", "cnpj": "", "mainCategory": "", "address": "", "phone": "", "whatsapp": "", "email": "", "website": "", "city": "", "uf": "" },`,
    `  "platforms": {`,
    perPlatform,
    `  },`,
    `  "competitors": [`,
    `    {`,
    `      "name": "", "businessName": "", "cnpj": "", "address": "", "phone": "", "whatsapp": "", "email": "", "website": "", "city": "", "uf": "", "distanceKm": 0,`,
    `      "platforms": {`,
    competitorPlatformSchema,
    `      }`,
    `    }`,
    `  ]`,
    `}`,
    ``,
    `REGRAS FINAIS (OBRIGATÓRIAS):`,
    `- Use a EVIDÊNCIA COLETADA NA WEB como fonte primária de fatos: exists, scores, e dados de identificação devem estar ANCORADOS nela.`,
    `- TODAS as 7 plataformas (gmn, facebook, instagram, site, waze, linkedin, tiktok) DEVEM aparecer com "exists": "true" ou "false" — NUNCA omita uma plataforma nem use string vazia em "exists".`,
    `- Se a evidência NÃO confirma uma plataforma para este CNPJ, use "exists": "false" e score 0 — está TOTALMENTE PROIBIDO inventar evidência (fotos, avaliações, posts) que não aparecem na evidência.`,
    `- scores APENAS 0|2|3 (0=não atende, 2=parcial, 3=atende plenamente). Se exists=false, TODOS os scores DEVEM ser 0.`,
    `- Exija consistência: não marque exists=true com todos os scores 0.`,
    `- strings vazias para nenhum dado de identificação que você não possa confirmar (email, telefone, site, etc.).`,
    `- NÃO escreva auditoria/texto markdown nesta chamada — o campo "content" NÃO existe neste JSON.`,
  ].join("\n");
}



// ---------------------------------------------------------------------------
// Pequenos helpers de exibição
// ---------------------------------------------------------------------------
/** Formata a data da auditoria com fallback (B12). */
export function formatClassificationDate(date: string | undefined): string {
  if (!date) return "data não informada";
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return "data não informada";
  return d.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" });
}