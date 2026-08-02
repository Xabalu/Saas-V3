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

/**
 * Converte um documento Markdown de nicho em perguntas estruturadas.
 * - `# Título` (nível 1) => Instruções de Sistema (texto abaixo dele)
 * - `## Pergunta X: ...` (nível 2) => título da pergunta
 * - Texto logo abaixo do `##` => corpo/descrição da pergunta
 */
export function parseNicheMarkdown(md: string, previous: NicheQuestion[] = []): ParsedNicheMarkdown {
  const lines = (md ?? "").replace(/\r\n/g, "\n").split("\n");
  const prevByTitle = new Map(previous.map((q) => [q.title.trim().toLowerCase(), q]));

  const questions: NicheQuestion[] = [];
  const intro: string[] = [];
  let current: { title: string; body: string[] } | null = null;
  let seenH2 = false;

  const flush = () => {
    if (!current) return;
    const title = current.title.trim();
    if (!title) {
      current = null;
      return;
    }
    const prev = prevByTitle.get(title.toLowerCase());
    const order = questions.length;
    questions.push({
      id: prev?.id ?? crypto.randomUUID(),
      title,
      body: current.body.join("\n").trim(),
      enabled: prev?.enabled ?? true,
      order,
      questionNumber: order + 1,
    });
    current = null;
  };

  for (const raw of lines) {
    const line = raw.trimEnd();
    const h2 = /^##\s+(.*)$/.exec(line);
    if (h2) {
      flush();
      seenH2 = true;
      const title = h2[1].replace(/^Pergunta\s*\d+\s*[:.\-–]\s*/i, "").trim();
      current = { title, body: [] };
      continue;
    }
    if (/^#\s+/.test(line)) {
      flush();
      continue;
    }
    if (current) current.body.push(line);
    else if (!seenH2) intro.push(line);
  }
  flush();

  return { systemInstructions: intro.join("\n").trim(), questions };
}

/** Gera o Markdown canônico a partir das perguntas (para manter os dois lados em sincronia). */
export function serializeNicheMarkdown(questions: NicheQuestion[], systemInstructions = ""): string {
  const parts: string[] = [];
  if (systemInstructions.trim()) parts.push(`# Instruções de Sistema\n${systemInstructions.trim()}`);
  questions
    .slice()
    .sort((a, b) => a.order - b.order)
    .forEach((q, i) => {
      parts.push(`## Pergunta ${i + 1}: ${q.title}${q.body ? `\n${q.body}` : ""}`);
    });
  return parts.join("\n\n") + (parts.length ? "\n" : "");
}

/** Perguntas ativas, na ordem correta — usado pelo apresentador. */
export function activeQuestions(questions: NicheQuestion[] = []): NicheQuestion[] {
  return questions.filter((q) => q.enabled).sort((a, b) => a.order - b.order);
}
