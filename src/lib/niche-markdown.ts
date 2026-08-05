import type { NicheQuestion } from "./db";

export function slugify(input: string): string {
  return input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 100);
}

export const SLUG_REGEX = /^[a-z0-9-]+$/;

export interface ParsedNicheMarkdown {
  systemInstructions: string;
  questions: NicheQuestion[];
}

/** Cabeçalho de pergunta: `## PERGUNTA 1 — ...`, `# PERGUNTA - ...`, `## PERGUNTA: ...` */
export const QUESTION_HEADING_REGEX = /^##?\s*PERGUNTA\s*(\d+)?\s*[—:.\-–]?\s*(.*)$/i;

const SYSTEM_KEYWORDS = ["instruções do sistema", "instrucoes do sistema", "regras de renderização", "regras de renderizacao", "idioma", "acessibilidade"];

const isSlideHeading = (line: string) => /^#\s*SLIDE\b/i.test(line.trim());

/**
 * Converte um documento Markdown de nicho em perguntas estruturadas.
 * - Blocos separados por `---` viram slides conceituais.
 * - Blocos que contenham palavras-chave de sistema viram `systemInstructions`.
 * - `## PERGUNTA n — Título` vira uma pergunta; as linhas abaixo viram o corpo.
 */
export function parseNicheMarkdown(md: string, previous: NicheQuestion[] = []): ParsedNicheMarkdown {
  const text = (md ?? "").replace(/\r\n/g, "\n");
  const prevByTitle = new Map(
    (previous || [])
      .filter((q) => Boolean(q && q.title))
      .map((q) => [(q.title || "").trim().toLowerCase(), q])
  );

  const blocks = text.split(/\n\s*---+\s*(?:\n|$)/);
  const questions: NicheQuestion[] = [];
  const instructions: string[] = [];

  blocks.forEach((block, blockIndex) => {
    const slideNumber = blockIndex + 1;
    const lower = block.toLowerCase();
    const hasQuestion = block.split("\n").some((l) => QUESTION_HEADING_REGEX.test(l.trim()));
    const isSystemBlock = !hasQuestion && SYSTEM_KEYWORDS.some((k) => lower.includes(k));

    if (isSystemBlock) {
      const cleaned = block
        .split("\n")
        .filter((l) => !isSlideHeading(l))
        .join("\n")
        .trim();
      if (cleaned) instructions.push(cleaned);
      return;
    }

    let current: { title: string; body: string[] } | null = null;
    const flush = () => {
      if (!current) return;
      const title = current.title.trim();
      if (title) {
        const prev = prevByTitle.get(title.toLowerCase());
        const order = questions.length;
        questions.push({
          id: prev?.id ?? crypto.randomUUID(),
          title,
          body: current.body.join("\n").trim(),
          enabled: prev?.enabled ?? true,
          order,
          questionNumber: order + 1,
          slideNumber,
        });
      }
      current = null;
    };

    for (const raw of block.split("\n")) {
      const line = raw.trimEnd();
      const m = QUESTION_HEADING_REGEX.exec(line.trim());
      if (m) {
        flush();
        current = { title: (m[2] ?? "").trim(), body: [] };
        continue;
      }
      if (isSlideHeading(line)) continue;
      if (current) current.body.push(line);
      else if (!hasQuestion && /^#{1,6}\s/.test(line.trim()) === false && line.trim()) {
        // texto solto fora de perguntas em bloco sem perguntas: preserva como instrução
        instructions.push(line.trim());
      }
    }
    flush();
  });

  return { systemInstructions: instructions.join("\n").trim(), questions };
}


/** Gera o Markdown canônico (formato NotebookLM) a partir das perguntas. */
export function serializeNicheMarkdown(questions: NicheQuestion[], systemInstructions = ""): string {
  const parts: string[] = [];
  const si = systemInstructions.trim();
  if (si) parts.push(`# SLIDE 1: DIRETRIZES\n${/^instru[çc][õo]es do sistema/i.test(si) ? si : `Instruções do sistema: ${si}`}`);
  questions
    .slice()
    .sort((a, b) => a.order - b.order)
    .forEach((q, i) => {
      parts.push(`## PERGUNTA ${i + 1} — ${q.title}${q.body ? `\n${q.body}` : ""}`);
    });
  return parts.join("\n\n---\n\n") + (parts.length ? "\n" : "");
}


/** Perguntas ativas, na ordem correta — usado pelo apresentador. */
export function activeQuestions(questions: NicheQuestion[] = []): NicheQuestion[] {
  return questions.filter((q) => q.enabled).sort((a, b) => a.order - b.order);
}
