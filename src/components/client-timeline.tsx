/* ============================================================
   ClientTimeline — audit log visual por cliente
   Reutiliza src/lib/history-format.ts para traduzir ações/deltas.
   ============================================================ */
import type { HistoryEntry } from "@/lib/db";
import { actionLabel, formatHistoryDelta, STAGE_LABELS } from "@/lib/history-format";
import { formatBRDateTime } from "@/lib/date-utils";

/** Cor do marcador conforme a ação (visual leve, sem re-theme). */
function dotTone(h: HistoryEntry): string {
  if (h.action === "move") {
    if (h.to === "cliente") return "bg-emerald-500";
    if (h.to === "proposta_recusada" || h.to === "proposta_excluida") return "bg-rose-500";
    return "bg-[color:var(--gold-accent)]";
  }
  if (h.action.startsWith("WhatsApp")) return "bg-emerald-500/70";
  if (h.action.startsWith("NPS")) return "bg-sky-500/80";
  if (h.action.includes("Ativação")) return "bg-[color:var(--success)]";
  return "bg-[color:var(--slate-light)]/60";
}

export function ClientTimeline({ history }: { history: HistoryEntry[] }) {
  if (!history || history.length === 0) {
    return (
      <p className="py-3 text-center text-[10px] text-[color:var(--slate-light)]">
        Nenhuma movimentação registrada para este cadastro.
      </p>
    );
  }

  return (
    <ol className="relative ml-2 space-y-3 border-l border-[color:var(--border-card)] pl-4">
      {history.map((h, i) => {
        const label = actionLabel(h);
        const delta = formatHistoryDelta(h);
        return (
          <li key={h.at ? `${h.at}-${i}` : i} className="relative">
            <span
              className={`absolute -left-[22px] top-1 size-2 rounded-full ${dotTone(h)}`}
              aria-hidden="true"
            />
            <div className="flex flex-col gap-0.5 text-[11px]">
              <div className="flex items-baseline justify-between gap-2">
                <span className="font-semibold text-[color:var(--text-main)]">{label}</span>
                <span className="shrink-0 text-[10px] text-[color:var(--slate-light)]">
                  {formatBRDateTime(h.at)}
                </span>
              </div>
              <div className="text-[10px] text-[color:var(--slate-light)]">
                Por: {h.operator || "Operador"}
              </div>
              {delta && (
                <div className="mt-0.5 rounded border border-[color:var(--border-card)] bg-[#0d0d0f]/50 px-2 py-1 font-mono text-[10px] text-[color:var(--slate-light)]">
                  {delta}
                </div>
              )}
              {h.from && h.to && (
                <div className="text-[10px] text-[color:var(--slate-light)]/70">
                  {STAGE_LABELS[h.from]} → {STAGE_LABELS[h.to]}
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
