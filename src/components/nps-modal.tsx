/* ============================================================
   NpsModal — pesquisa de satisfação pós-primeiro mês (F9)
   Compartilhado entre o card de Clientes V3 e o painel de risco.
   Persistência: accountData.nps via onSave (cada caller decide).
   ============================================================ */
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { MessageSquare, X, Check } from "lucide-react";
import type { Client } from "@/lib/db";
import { useDialogs } from "@/components/app-dialogs";

export function NpsModal({
  client,
  onClose,
  onSave,
}: {
  client: Client;
  onClose: () => void;
  onSave: (score: number, comment: string) => Promise<void>;
}) {
  const { notify } = useDialogs();
  const [score, setScore] = useState<number | null>(client.accountData?.nps?.score ?? null);
  const [comment, setComment] = useState(client.accountData?.nps?.comment ?? "");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const handleSave = async () => {
    if (score === null || saving) return;
    setSaving(true);
    try {
      await onSave(score, comment.trim());
      notify({
        title: "NPS registrado",
        description: `${client.name} · ${score}/10`,
        tone: "success",
      });
      onClose();
    } catch (err: any) {
      notify({ title: "Erro ao salvar NPS", description: err?.message, tone: "danger" });
      setSaving(false);
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`NPS de ${client.name}`}
      className="fixed inset-0 z-[115] grid min-h-dvh place-items-center overflow-y-auto bg-[color:var(--modal-backdrop)] p-3 backdrop-blur-sm sm:p-4 animate-tab-in"
      onClick={onClose}
    >
      <div
        className="glass-card animate-scale-in max-h-[calc(100dvh-2rem)] w-full max-w-md overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[color:var(--border-card)] px-5 py-4">
          <div className="flex items-center gap-2">
            <MessageSquare className="size-4 text-[color:var(--gold-accent)]" />
            <h3 className="font-display text-base font-bold uppercase">Pesquisa de Satisfação</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-[color:var(--slate-light)] hover:text-[color:var(--text-main)]"
            aria-label="Fechar"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="space-y-4 px-5 pb-5 pt-4">
          <div className="rounded-lg border border-[color:var(--border-card)] bg-[color:var(--navy-deep)]/80 p-3 text-xs">
            <div className="font-bold text-[color:var(--text-main)]">{client.name}</div>
            <div className="text-[11px] text-[color:var(--slate-light)]">
              De 0 a 10, o quanto {client.name} recomendaria o nosso trabalho?
            </div>
          </div>

          <div>
            <label className="input-label">Nota (0 a 10)</label>
            <div className="flex flex-wrap gap-1.5">
              {Array.from({ length: 11 }, (_, i) => (
                <button
                  key={i}
                  type="button"
                  onClick={() => setScore(i)}
                  className={`size-8 rounded-lg text-[11px] font-bold transition ${
                    score === i
                      ? i >= 9
                        ? "bg-emerald-500 text-white"
                        : i >= 7
                          ? "bg-[color:var(--gold-accent)] text-[#0d0d0f]"
                          : "bg-rose-500 text-white"
                      : "border border-[color:var(--border-card)] bg-[color:var(--navy-deep)] text-[color:var(--slate-light)] hover:border-[color:var(--border-glass)]"
                  }`}
                >
                  {i}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="input-label">Comentário (opcional)</label>
            <textarea
              className="input-field h-20 resize-y"
              placeholder="O que o cliente disse sobre o serviço?"
              value={comment}
              onChange={(e) => setComment(e.target.value)}
            />
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-[color:var(--border-card)] pt-4">
            <button type="button" onClick={onClose} className="btn-ghost text-xs">
              Cancelar
            </button>
            <button
              type="button"
              onClick={() => void handleSave()}
              disabled={score === null || saving}
              className="btn-gold inline-flex items-center gap-1.5 text-xs font-semibold"
            >
              <Check className="size-3.5" /> {saving ? "Salvando..." : "Registrar NPS"}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
