import type { ReactNode } from "react";

// ---------------------------------------------------------------------------
// Renderizador markdown SEGURO (B4) para o conteúdo da auditoria de IA.
// SEM dangerouslySetInnerHTML e SEM dependência nova (DOMPurify): o React
// escapa strings, então o único vetor XSS (raw HTML via dangerouslySetInnerHTML)
// simplesmente não é usado. Esse arquivo é .tsx porque produz JSX.
// ---------------------------------------------------------------------------
export function formatContent(md: string | undefined): ReactNode[] {
  const text = (md ?? "").trim();
  if (!text) {
    return [
      <p key="empty" className="text-xs text-[color:var(--slate-light)]">
        Nenhuma auditoria de IA ainda.
      </p>,
    ];
  }
  const out: ReactNode[] = [];
  let key = 0;
  let listBuffer: { type: "ul" | "ol"; items: ReactNode[] } | null = null;

  const flush = () => {
    if (listBuffer) {
      const Tag = listBuffer.type;
      out.push(
        <Tag key={key++} className="my-2 list-inside space-y-1">
          {listBuffer.items}
        </Tag>,
      );
      listBuffer = null;
    }
  };

  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) {
      flush();
      continue;
    }
    if (/^#{3}\s+/.test(line)) {
      flush();
      out.push(
        <h4 key={key++} className="mt-3 font-display text-sm font-bold text-[color:var(--gold-accent)]">
          {line.replace(/^#{3}\s+/, "")}
        </h4>,
      );
      continue;
    }
    if (/^#{1,2}\s+/.test(line)) {
      flush();
      out.push(
        <h3 key={key++} className="mt-3 font-display text-base font-bold">
          {line.replace(/^#{1,2}\s+/, "")}
        </h3>,
      );
      continue;
    }
    if (/^[-*]\s+/.test(line)) {
      if (!listBuffer || listBuffer.type !== "ul") {
        flush();
        listBuffer = { type: "ul", items: [] };
      }
      listBuffer.items.push(
        <li key={key++} className="text-xs leading-relaxed">
          {renderInline(line.replace(/^[-*]\s+/, ""))}
        </li>,
      );
      continue;
    }
    if (/^\d+[.)]\s+/.test(line)) {
      if (!listBuffer || listBuffer.type !== "ol") {
        flush();
        listBuffer = { type: "ol", items: [] };
      }
      listBuffer.items.push(
        <li key={key++} className="text-xs leading-relaxed">
          {renderInline(line.replace(/^\d+[.)]\s+/, ""))}
        </li>,
      );
      continue;
    }
    if (/^---+$/.test(line)) {
      flush();
      out.push(<hr key={key++} className="my-3 border-[color:var(--border-card)]" />);
      continue;
    }
    flush();
    out.push(
      <p key={key++} className="text-xs leading-relaxed">
        {renderInline(line)}
      </p>,
    );
  }
  flush();
  return out;
}

/** Quebra **negrito** em spans; todo o resto vira texto puro (escapado pelo React). */
function renderInline(text: string): ReactNode[] {
  const parts = text.split(/\*\*(.+?)\*\*/g);
  return parts.map((part, i) =>
    i % 2 === 1 ? (
      <strong key={i} className="font-semibold">
        {part}
      </strong>
    ) : (
      <span key={i}>{part}</span>
    ),
  );
}