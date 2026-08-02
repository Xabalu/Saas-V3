import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useMemo, useState, useRef, useCallback } from "react";
import { ChevronLeft, ChevronRight, Maximize2, X, Clock, StickyNote, AlertTriangle } from "lucide-react";
import { db, type Slide } from "@/lib/db";
import { activeQuestions } from "@/lib/niche-markdown";

import { usePrivacyStore } from "@/lib/stores/privacy-store";
import { z } from "zod";

export const Route = createFileRoute("/apresentacao/$id")({
  validateSearch: (s) => z.object({ clientId: z.number().optional(), nicheId: z.number().optional() }).parse(s),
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
  const setPrivacy = usePrivacyStore((s) => s.setPrivacy);
  const template = useLiveQuery(() => db.templates.get(Number(id)), [id]);
  const niche = useLiveQuery(async () => (nicheId ? await db.niches.get(nicheId) : undefined), [nicheId]);
  const client = useLiveQuery(async () => (clientId ? await db.clients.get(clientId) : undefined), [clientId]);

  type Item = { type: "slide" | "question"; data: Slide; qIndex?: number; qTotal?: number };

  const items: Item[] = useMemo(() => {
    if (!template) return [];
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
    template.slides.forEach((slide, idx) => {
      out.push({ type: "slide", data: slide });
      if (idx + 1 === insertIndex) out.push(...questionItems);
    });
    if (insertIndex > template.slides.length) out.push(...questionItems);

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

  const exit = useCallback(() => {
    setPrivacy(true);
    try { notesWin.current?.close(); } catch {}
    if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
    navigate({ to: "/apresentar" });
  }, [navigate, setPrivacy]);

  // Avisa se sair do fullscreen durante a apresentação
  useEffect(() => {
    if (!started) return;
    const onFs = () => setFsWarning(!document.fullscreenElement);
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, [started]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === " " || e.key === "PageDown") setI((v) => Math.min(v + 1, slides.length - 1));
      if (e.key === "ArrowLeft" || e.key === "PageUp") setI((v) => Math.max(v - 1, 0));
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
    notesWin.current = window.open("/apresentacao/notas", "mv3-notas", "width=520,height=760");
  };

  const mm = String(Math.floor(elapsed / 60)).padStart(2, "0");
  const ss = String(elapsed % 60).padStart(2, "0");

  if (!template) return <div className="grid min-h-screen place-items-center text-[color:var(--slate-light)]">Carregando apresentação…</div>;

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

      <div key={i} className="animate-tab-in mx-auto flex min-h-screen max-w-5xl flex-col items-center justify-center p-8 text-center">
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
    </div>
  );
}
