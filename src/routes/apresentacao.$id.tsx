import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState, useRef, useCallback } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, Maximize2, X, Clock, StickyNote, AlertTriangle, Calendar, MoveRight, Check } from "lucide-react";
import { type Slide } from "@/lib/db";
import { useTemplate, useNiches, useClient, useUpdateClient } from "@/hooks/use-turso";
import { activeQuestions } from "@/lib/niche-markdown";
import { usePrivacyStore } from "@/lib/stores/privacy-store";
import { useDialogs } from "@/components/app-dialogs";
import { z } from "zod";

export const Route = createFileRoute("/apresentacao/$id")({
  validateSearch: (s) =>
    z
      .object({
        clientId: z.union([z.string(), z.number()]).optional(),
        nicheId: z.union([z.string(), z.number()]).optional(),
      })
      .parse(s),
  head: () => ({
    meta: [
      { title: "Apresentação ao vivo — SaaS Método V3" },
      { name: "description", content: "Apresentador ao vivo em tela cheia com injeção de perguntas do nicho." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: PresenterPage,
});

const NOTES_CHANNEL = "mv3-presenter-notes";

function PresenterPage() {
  const { id } = Route.useParams();
  const { clientId, nicheId } = Route.useSearch();
  const navigate = useNavigate();
  const { notify } = useDialogs();
  const setPrivacy = usePrivacyStore((s) => s.setPrivacy);
  const { data: template, isLoading: loadingTemplate } = useTemplate(id);
  const { data: niches = [] } = useNiches();
  const niche = nicheId ? niches.find((n) => n.id === nicheId) : undefined;
  const { data: client } = useClient(clientId ? String(clientId) : undefined);
  const updateClientMut = useUpdateClient();

  const [showRn1FinishModal, setShowRn1FinishModal] = useState(false);
  const [reuniao2Date, setReuniao2Date] = useState("");
  const [proposalValueNum, setProposalValueNum] = useState<number | undefined>(undefined);
  const [meetingNotes, setMeetingNotes] = useState("");
  const [advanceToProposta, setAdvanceToProposta] = useState(true);
  const [isSubmittingRn1, setIsSubmittingRn1] = useState(false);

  type Item = { type: "slide" | "question"; data: Slide; qIndex?: number; qTotal?: number };

  const items: Item[] = useMemo(() => {
    if (!template) return [];
    const slidesList = template.slides ?? [];
    const qs = activeQuestions(niche?.questions ?? []);
    const questionItems: Item[] = qs.map((q, idx) => ({
      type: "question",
      data: { id: q.id, title: q.title, body: q.body },
      qIndex: idx + 1,
      qTotal: qs.length,
    }));
    const insertIndex = template.questionInsertAfterSlide ?? 0;
    const out: Item[] = [];

    if (insertIndex === 0) out.push(...questionItems);
    slidesList.forEach((slide, idx) => {
      out.push({ type: "slide", data: slide });
      if (idx + 1 === insertIndex) out.push(...questionItems);
    });
    if (insertIndex > slidesList.length) out.push(...questionItems);

    return out;
  }, [template, niche]);

  const slides: Slide[] = useMemo(() => items.map((it) => it.data), [items]);

  const [i, setI] = useState(0);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const [started, setStarted] = useState(false);
  const [fsWarning, setFsWarning] = useState(false);
  const notesWin = useRef<Window | null>(null);

  useEffect(() => {
    if (!started) return;
    const t = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(t);
  }, [started]);

  const goFullscreen = useCallback(() => {
    rootRef.current?.requestFullscreen?.().catch(() => {});
  }, []);

  const start = () => {
    setStarted(true);
    goFullscreen();
  };

  const doExit = useCallback(() => {
    setPrivacy(true);
    try { notesWin.current?.close(); } catch {}
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    navigate({ to: "/apresentar" });
  }, [navigate, setPrivacy]);

  const exit = useCallback(() => {
    if (template?.type === "RN1" && client) {
      if (client.proposalValue && !proposalValueNum) {
        setProposalValueNum(client.proposalValue);
      } else if (client.estimatedValue && !proposalValueNum) {
        setProposalValueNum(client.estimatedValue);
      }
      setShowRn1FinishModal(true);
      return;
    }
    doExit();
  }, [template, client, doExit, proposalValueNum]);

  const handleConfirmRn1Finish = async () => {
    if (!client?.id || isSubmittingRn1) return;
    setIsSubmittingRn1(true);
    try {
      const patch: any = {};
      if (proposalValueNum) {
        patch.proposalValue = proposalValueNum;
      }
      const updatedAccountData = {
        ...(client.accountData ?? {}),
        reuniao2Date: reuniao2Date || undefined,
        meetingNotes: meetingNotes.trim() || undefined,
      };
      patch.accountData = updatedAccountData;

      const newHistory: any[] = [
        {
          at: Date.now(),
          operator: "Modo Palco",
          action: advanceToProposta
            ? "Diagnóstico Concluído — Agendamento de Reunião 2 (Proposta)"
            : "Diagnóstico Concluído — Anotações Salvas",
          from: client.stage,
          to: advanceToProposta ? "proposta" : client.stage,
          delta: {
            reuniao2Date: reuniao2Date || null,
            proposalValue: proposalValueNum || client.proposalValue || null,
            meetingNotes: meetingNotes.trim() || null,
          },
        },
      ];

      if (advanceToProposta) {
        patch.stage = "proposta";
      }

      await updateClientMut.mutateAsync({
        id: String(client.id),
        patch,
        newHistory,
      });

      notify({
        title: advanceToProposta ? "Cliente avançado para Reunião Proposta!" : "Dados da Reunião 2 salvos",
        description: reuniao2Date ? `Data da Reunião 2: ${reuniao2Date}` : undefined,
        tone: "success",
      });
      setShowRn1FinishModal(false);
      doExit();
    } catch (err: any) {
      notify({ title: "Erro ao atualizar cliente", description: err?.message, tone: "danger" });
    } finally {
      setIsSubmittingRn1(false);
    }
  };

  // Avisa se sair do fullscreen durante a apresentação
  useEffect(() => {
    if (!started) return;
    const onFs = () => setFsWarning(!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, [started]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === " " || e.key === "PageDown") {
        e.preventDefault();
        setI((v) => Math.min(v + 1, slides.length - 1));
      }
      if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        setI((v) => Math.max(v - 1, 0));
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [slides.length]);

  // Sincroniza a janela de notas (segunda tela) — nunca renderiza notas na tela projetada
  useEffect(() => {
    if (typeof window === "undefined" || !("BroadcastChannel" in window)) return;
    const ch = new BroadcastChannel(NOTES_CHANNEL);
    ch.postMessage({
      index: i,
      total: slides.length,
      current: slides[i] ?? null,
      next: slides[i + 1] ?? null,
      elapsed,
      client: client?.name ?? null,
    });
    return () => ch.close();
  }, [i, slides, elapsed, client]);

  const openNotes = () => {
    const win = window.open("/apresentacao/notas", "mv3-notas", "width=520,height=760");
    if (!win) {
      notify({
        title: "Pop-up bloqueado pelo navegador",
        description: "Permita janelas pop-up neste site para abrir a tela secundária de notas.",
        tone: "danger",
      });
      return;
    }
    notesWin.current = win;
  };

  const mm = String(Math.floor(elapsed / 60)).padStart(2, "0");
  const ss = String(elapsed % 60).padStart(2, "0");

  if (loadingTemplate) {
    return <div className="grid min-h-screen place-items-center text-[color:var(--slate-light)]">Carregando apresentação…</div>;
  }

  if (!template) {
    return (
      <div className="grid min-h-screen place-items-center bg-[color:var(--bg-app)] p-6 text-center">
        <div className="animate-tab-in max-w-md space-y-4">
          <h1 className="font-display text-2xl uppercase">Template não encontrado</h1>
          <p className="text-sm text-[color:var(--slate-light)]">
            A apresentação solicitada não existe ou foi removida da biblioteca.
          </p>
          <button onClick={() => navigate({ to: "/apresentar" })} className="btn-gold px-6 py-2">
            Voltar para o Modo Palco
          </button>
        </div>
      </div>
    );
  }

  if (!started) {
    return (
      <div className="grid min-h-screen place-items-center bg-[color:var(--bg-app)] p-6 text-center">
        <div className="animate-tab-in max-w-md">
          <div className="text-[10px] font-bold uppercase tracking-[0.4em] text-[color:var(--gold-accent)]">{template.type} · {slides.length} slides</div>
          <h1 className="mt-4 font-display text-3xl uppercase leading-tight md:text-5xl">{template.name}</h1>
          {client && <p className="mt-3 text-sm text-[color:var(--slate-light)]">Reunião com <strong className="text-[color:var(--text-main)]">{client.name}</strong>{client.company ? ` — ${client.company}` : ""}</p>}
          <button onClick={start} className="btn-gold mt-8 w-full py-3">Entrar em tela cheia e iniciar</button>
          <button onClick={openNotes} className="btn-ghost mt-2 inline-flex w-full items-center justify-center gap-2 text-xs"><StickyNote className="size-3.5" /> Abrir notas em segunda tela</button>
          <button onClick={exit} className="mt-4 text-xs text-[color:var(--slate-light)] underline">Cancelar</button>
        </div>
      </div>
    );
  }

  const currentItem = items[i];
  const current = currentItem?.data;

  return (
    <div ref={rootRef} className="relative min-h-screen bg-[color:var(--bg-app)]">
      {fsWarning && (
        <div className="absolute inset-x-0 top-0 z-20 flex items-center justify-center gap-2 bg-[color:var(--warning,#f59e0b)]/90 px-4 py-2 text-xs font-semibold text-[#0d0d0f]">
          <AlertTriangle className="size-3.5" /> Você saiu da tela cheia — a área de trabalho pode estar visível.
          <button onClick={goFullscreen} className="ml-2 rounded bg-[#0d0d0f]/20 px-2 py-0.5">Voltar</button>
        </div>
      )}

      <div className="absolute left-4 top-4 z-10 flex items-center gap-2">
        <button onClick={exit} className="btn-ghost !p-2" aria-label="Encerrar apresentação">
          <X className="size-4" />
        </button>
        <div className="flex items-center gap-1.5 rounded-md border border-[color:var(--border-card)] bg-[color:var(--surface-raised)]/70 px-3 py-1.5 text-xs backdrop-blur">
          <Clock className="size-3.5 text-[color:var(--gold-accent)]" /> {mm}:{ss}
        </div>
        {client && <div className="rounded-md border border-[color:var(--border-card)] bg-[color:var(--surface-raised)]/70 px-3 py-1.5 text-xs backdrop-blur">{client.name}{client.company ? ` — ${client.company}` : ""}</div>}
      </div>
      <div className="absolute right-4 top-4 z-10 flex items-center gap-2">
        <button onClick={openNotes} className="btn-ghost !p-2" aria-label="Abrir notas do apresentador"><StickyNote className="size-4" /></button>
        <button onClick={goFullscreen} className="btn-ghost !p-2" aria-label="Tela cheia"><Maximize2 className="size-4" /></button>
      </div>

      {currentItem?.type === "slide" && current?.imageDataUrl ? (
        <div key={i} className="animate-tab-in flex min-h-screen items-center justify-center bg-[#08080a] p-0">
          <img src={current.imageDataUrl} alt={current.title || `Slide ${i + 1}`} className="max-h-screen w-full object-contain" />
        </div>
      ) : (
        <div key={i} className="animate-tab-in mx-auto flex min-h-screen max-w-5xl flex-col items-center justify-center p-8 text-center">
          {current ? (
            currentItem?.type === "question" ? (
              <div className="glass-card w-full max-w-4xl border-[color:var(--gold-accent)]/30 p-10 text-left shadow-2xl">
                <span className="inline-flex items-center rounded-md border border-[color:var(--gold-accent)]/40 bg-[color:var(--gold-accent)]/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[0.3em] text-[color:var(--gold-accent)]">
                  Pergunta {currentItem.qIndex} de {currentItem.qTotal}
                </span>
                <h1 className="mt-6 font-display text-3xl leading-tight text-[color:var(--gold-accent)] md:text-5xl">{current.title}</h1>
                {current.body && <p className="mt-6 whitespace-pre-line text-lg leading-relaxed text-[color:var(--slate-light)] md:text-xl">{current.body}</p>}
              </div>
            ) : (
              <>
                <div className="mb-6 text-[10px] font-bold uppercase tracking-[0.4em] text-[color:var(--gold-accent)]">Slide {i + 1} de {slides.length}</div>
                <h1 className="font-display text-4xl leading-tight md:text-6xl">{current.title}</h1>
                <p className="mt-8 max-w-3xl whitespace-pre-line text-lg text-[color:var(--slate-light)] md:text-xl">{current.body}</p>
              </>
            )
          ) : (
            <p className="text-[color:var(--slate-light)]">Sem slides.</p>
          )}
        </div>
      )}


      <button onClick={() => setI((v) => Math.max(v - 1, 0))} disabled={i === 0} className="absolute left-4 top-1/2 z-10 grid size-12 -translate-y-1/2 place-items-center rounded-full border border-[color:var(--border-glass)] bg-[color:var(--surface-raised)]/70 text-[color:var(--gold-accent)] backdrop-blur disabled:opacity-30" aria-label="Slide anterior">
        <ChevronLeft className="size-5" />
      </button>
      <button onClick={() => setI((v) => Math.min(v + 1, slides.length - 1))} disabled={i >= slides.length - 1} className="absolute right-4 top-1/2 z-10 grid size-12 -translate-y-1/2 place-items-center rounded-full border border-[color:var(--border-glass)] bg-[color:var(--surface-raised)]/70 text-[color:var(--gold-accent)] backdrop-blur disabled:opacity-30" aria-label="Próximo slide">
        <ChevronRight className="size-5" />
      </button>

      <div className="absolute bottom-4 left-1/2 z-10 -translate-x-1/2">
        <div className="h-1 w-64 overflow-hidden rounded-full bg-[color:var(--surface-raised)]">
          <div className="h-full bg-[color:var(--gold-accent)] transition-all" style={{ width: `${((i + 1) / Math.max(slides.length, 1)) * 100}%` }} />
        </div>
      </div>

      {showRn1FinishModal && typeof document !== "undefined" && createPortal(
        <div className="fixed inset-0 z-[120] grid place-items-center overflow-y-auto bg-black/80 p-4 backdrop-blur-md animate-tab-in" onClick={() => setShowRn1FinishModal(false)}>
          <div className="glass-card animate-scale-in w-full max-w-lg overflow-hidden p-6 text-left" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-[color:var(--border-card)] pb-3">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-[0.2em] text-[color:var(--gold-accent)]">Diagnóstico Concluído</span>
                <h3 className="font-display text-lg font-bold">Próximos Passos do Cliente</h3>
              </div>
              <button onClick={() => setShowRn1FinishModal(false)} className="btn-ghost !p-1.5"><X className="size-4" /></button>
            </div>

            <div className="mt-4 space-y-4 text-sm">
              <p className="text-xs text-[color:var(--slate-light)]">
                Você concluiu a reunião de Diagnóstico para <strong className="text-[color:var(--text-main)]">{client?.name}</strong>. Defina os próximos passos para dar sequência ao fluxo comercial.
              </p>

              <div>
                <label className="mb-1.5 flex items-center gap-2 text-xs font-semibold text-[color:var(--text-main)]">
                  <Calendar className="size-4 text-[color:var(--gold-accent)]" /> Data e Horário da Reunião 2 (Proposta)
                </label>
                <input
                  type="datetime-local"
                  className="input-field w-full"
                  value={reuniao2Date}
                  onChange={(e) => setReuniao2Date(e.target.value)}
                />
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[color:var(--text-main)]">
                  Valor Proposto Estimado (R$)
                </label>
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-[color:var(--slate-light)]">R$</span>
                  <input
                    type="number"
                    min={0}
                    step={100}
                    className="input-field w-full pl-9"
                    placeholder="Ex: 2500"
                    value={proposalValueNum ?? ""}
                    onChange={(e) => setProposalValueNum(Number(e.target.value) || undefined)}
                  />
                </div>
              </div>

              <div>
                <label className="mb-1.5 block text-xs font-semibold text-[color:var(--text-main)]">
                  Dores do Cliente & Anotações da Reunião 1
                </label>
                <textarea
                  rows={3}
                  className="input-field w-full"
                  placeholder="Principais objeções, orçamento, metas e dores citadas durante a reunião..."
                  value={meetingNotes}
                  onChange={(e) => setMeetingNotes(e.target.value)}
                />
              </div>

              <label className="flex items-start gap-2.5 rounded-lg border border-[color:var(--border-card)] bg-[color:var(--navy-surface)] p-3 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  className="mt-0.5 size-4 accent-[color:var(--gold-accent)]"
                  checked={advanceToProposta}
                  onChange={(e) => setAdvanceToProposta(e.target.checked)}
                />
                <div>
                  <div className="font-semibold text-[color:var(--text-main)]">Mover cliente para "REU. PROPOSTA" no Kanban</div>
                  <div className="text-[11px] text-[color:var(--slate-light)]">Avança o estágio do cliente no funil de vendas para a coluna de proposta comercial.</div>
                </div>
              </label>
            </div>

            <div className="mt-6 flex items-center justify-end gap-2 border-t border-[color:var(--border-card)] pt-4">
              <button
                type="button"
                className="btn-ghost text-xs"
                onClick={() => { setShowRn1FinishModal(false); doExit(); }}
              >
                Apenas Sair
              </button>
              <button
                type="button"
                disabled={isSubmittingRn1}
                className="btn-gold inline-flex items-center gap-1.5 text-xs font-semibold"
                onClick={handleConfirmRn1Finish}
              >
                <Check className="size-3.5" /> {isSubmittingRn1 ? "Salvando..." : "Salvar & Concluir Reunião"}
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
