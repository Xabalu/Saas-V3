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
      cnpj: (ci.cnpj ?? base.clientInfo.cnpj ?? "").replace(/\D/g, ""),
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
  /** Modo auto: dados para a IA pesquisar. */
  businessName?: string;
  cnpj?: string;
  websiteUrl?: string;
  context?: string; // cidade/estado
  /** Modo manual: URLs fornecidas pelo usuário (até 7). */
  urls?: string[];
}

export function buildClassificationPrompt(input: RunClassificationAiInput): string {
  const sources =
    input.mode === "auto"
      ? `DADOS DE ENTRADA PARA BUSCA AMPLA:\n- Nome do negócio: ${input.businessName ?? ""}\n- CNPJ: ${input.cnpj ?? ""}\n- Website: ${input.websiteUrl ?? ""}\n- Contexto (cidade/estado): ${input.context ?? ""}`
      : `FONTES DE DADOS FORNECIDAS PELO USUÁRIO (analise SOMENTE estas):\n${(input.urls ?? [])
          .filter(Boolean)
          .join("\n")}`;

  const perPlatform = PLATFORM_KEYS.map((k) => {
    const ids = PLATFORM_QUESTIONS[k]
      .map(
        (q) =>
          `    "${q.id}": { "score": 0, "critical": "...", "constructive": "..." }`,
      )
      .join(",\n");
    return `  "${k}": {\n    "exists": "true" | "false",\n    "answers": {\n${ids}\n    }\n  }`;
  }).join(",\n");

  return [
    `Você é o Dr. Marcus Silva, Analista de BI Sênior. Audite a presença digital do estabelecimento.`,
    sources,
    ``,
    `Responda SOMENTE com JSON válido (sem markdown, sem crases) exatamente neste formato:`,
    `{`,
    `  "clientInfo": { "businessName": "", "company": "", "cnpj": "", "mainCategory": "", "address": "", "phone": "", "whatsapp": "", "email": "", "website": "", "city": "", "uf": "" },`,
    `  "platforms": {`,
    perPlatform,
    `  },`,
    `  "aiAudit": { "content": "## Pontos Fortes\\n...\\n\\n## Pontos Fracos\\n...\\n\\n## Recomendações\\n- ..." }`,
    `}`,
    ``,
    `Regras: exists "true" apenas se houver evidência; scores 0|2|3; strings vazias para desconhecidos; aiAudit.content em markdown com Pontos Fortes/Fracos/Recomendações.`,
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