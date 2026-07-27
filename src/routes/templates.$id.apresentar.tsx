import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useMemo, useState, useRef } from "react";
import { ChevronLeft, ChevronRight, Maximize2, X, Clock } from "lucide-react";
import { db, type Slide } from "@/lib/db";
import { z } from "zod";

export const Route = createFileRoute("/templates/$id/apresentar")({
  validateSearch: (s) => z.object({ clientId: z.number().optional(), nicheId: z.number().optional() }).parse(s),
  head: ({ params }) => ({
    meta: [
      { title: `Apresentação — SaaS Método V3` },
      { name: "description", content: "Apresentador ao vivo em tela cheia com injeção de perguntas do nicho." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: PresenterPage,
});

function PresenterPage() {
  const { id } = Route.useParams();
  const { clientId, nicheId } = Route.useSearch();
  const navigate = useNavigate();
  const template = useLiveQuery(() => db.templates.get(Number(id)), [id]);
  const niche = useLiveQuery(() => async () => (nicheId ? await db.niches.get(nicheId) : undefined), [nicheId]);
  const client = useLiveQuery(() => async () => (clientId ? await db.clients.get(clientId) : undefined), [clientId]);

  const slides: Slide[] = useMemo(() => {
    if (!template) return [];
    const inject: Slide[] = (niche?.questions ?? []).filter((q) => q.active).map((q) => ({ id: q.id, title: q.title, body: q.text }));
    const cut = Math.min(Math.max(template.questionInsertAfterSlide, 0), template.slides.length);
    return [...template.slides.slice(0, cut), ...inject, ...template.slides.slice(cut)];
  }, [template, niche]);

  const [i, setI] = useState(0);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    const t = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight" || e.key === " ") setI((v) => Math.min(v + 1, slides.length - 1));
      if (e.key === "ArrowLeft") setI((v) => Math.max(v - 1, 0));
      if (e.key === "Escape") document.exitFullscreen?.().catch(() => {});
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [slides.length]);

  const goFullscreen = () => rootRef.current?.requestFullscreen?.().catch(() => {});
  const mm = String(Math.floor(elapsed / 60)).padStart(2, "0");
  const ss = String(elapsed % 60).padStart(2, "0");

  if (!template) return <div className="grid min-h-screen place-items-center text-[color:var(--slate-light)]">Carregando apresentação…</div>;
  const current = slides[i];

  return (
    <div ref={rootRef} className="relative min-h-screen bg-[color:var(--bg-app)]">
      <div className="absolute left-4 top-4 z-10 flex items-center gap-2">
        <button onClick={() => navigate({ to: "/progresso" })} className="btn-ghost !p-2" aria-label="Sair">
          <X className="size-4" />
        </button>
        <div className="flex items-center gap-1.5 rounded-md border border-[color:var(--border-card)] bg-[color:var(--navy-surface)]/70 px-3 py-1.5 text-xs backdrop-blur">
          <Clock className="size-3.5 text-[color:var(--gold-accent)]" /> {mm}:{ss}
        </div>
        {client && <div className="rounded-md border border-[color:var(--border-card)] bg-[color:var(--navy-surface)]/70 px-3 py-1.5 text-xs backdrop-blur">{client.name}{client.company ? ` — ${client.company}` : ""}</div>}
      </div>
      <button onClick={goFullscreen} className="absolute right-4 top-4 z-10 btn-ghost !p-2" aria-label="Tela cheia">
        <Maximize2 className="size-4" />
      </button>

      <div className="mx-auto flex min-h-screen max-w-5xl flex-col items-center justify-center p-8 text-center">
        {current ? (
          <>
            <div className="mb-6 text-[10px] font-bold uppercase tracking-[0.4em] text-[color:var(--gold-accent)]">Slide {i + 1} de {slides.length}</div>
            <h1 className="font-display text-4xl font-bold leading-tight md:text-6xl">{current.title}</h1>
            <p className="mt-8 max-w-3xl whitespace-pre-line text-lg text-[color:var(--slate-light)] md:text-xl">{current.body}</p>
          </>
        ) : (
          <p className="text-[color:var(--slate-light)]">Sem slides.</p>
        )}
      </div>

      <button onClick={() => setI((v) => Math.max(v - 1, 0))} disabled={i === 0} className="absolute left-4 top-1/2 z-10 grid size-12 -translate-y-1/2 place-items-center rounded-full border border-[color:var(--border-glass)] bg-[color:var(--navy-surface)]/70 text-[color:var(--gold-accent)] backdrop-blur disabled:opacity-30">
        <ChevronLeft className="size-5" />
      </button>
      <button onClick={() => setI((v) => Math.min(v + 1, slides.length - 1))} disabled={i >= slides.length - 1} className="absolute right-4 top-1/2 z-10 grid size-12 -translate-y-1/2 place-items-center rounded-full border border-[color:var(--border-glass)] bg-[color:var(--navy-surface)]/70 text-[color:var(--gold-accent)] backdrop-blur disabled:opacity-30">
        <ChevronRight className="size-5" />
      </button>

      <div className="absolute bottom-4 left-1/2 z-10 -translate-x-1/2">
        <div className="h-1 w-64 overflow-hidden rounded-full bg-[color:var(--navy-deep)]">
          <div className="h-full bg-[color:var(--gold-accent)] transition-all" style={{ width: `${((i + 1) / Math.max(slides.length, 1)) * 100}%` }} />
        </div>
      </div>
    </div>
  );
}
