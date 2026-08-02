import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";

export const Route = createFileRoute("/apresentacao/notas")({
  head: () => ({
    meta: [
      { title: "Notas do apresentador — Método V3" },
      { name: "description", content: "Janela auxiliar com o slide atual, o próximo e o cronômetro da reunião." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: NotesWindow,
});

type Payload = {
  index: number;
  total: number;
  current: { title: string; body: string } | null;
  next: { title: string; body: string } | null;
  elapsed: number;
  client: string | null;
};

function NotesWindow() {
  const [data, setData] = useState<Payload | null>(null);

  useEffect(() => {
    if (!("BroadcastChannel" in window)) return;
    const ch = new BroadcastChannel("mv3-presenter-notes");
    ch.onmessage = (e) => setData(e.data as Payload);
    return () => ch.close();
  }, []);

  const mm = String(Math.floor((data?.elapsed ?? 0) / 60)).padStart(2, "0");
  const ss = String((data?.elapsed ?? 0) % 60).padStart(2, "0");

  return (
    <div className="min-h-screen bg-[color:var(--bg-app)] p-5">
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-bold uppercase tracking-[0.3em] text-[color:var(--gold-accent)]">Notas do apresentador</span>
        <span className="num-tabular rounded-md border border-[color:var(--border-card)] px-2 py-1 text-xs">{mm}:{ss}</span>
      </div>
      {data?.client && <p className="mt-2 text-xs text-[color:var(--slate-light)]">{data.client}</p>}

      {!data ? (
        <p className="mt-10 text-sm text-[color:var(--slate-light)]">Aguardando a apresentação… mantenha esta janela na sua tela pessoal.</p>
      ) : (
        <>
          <div className="glass-card mt-5 p-4">
            <div className="text-[10px] uppercase tracking-widest text-[color:var(--slate-light)]">Slide atual · {data.index + 1}/{data.total}</div>
            <h2 className="mt-1 font-display text-lg leading-tight">{data.current?.title ?? "—"}</h2>
            <p className="mt-2 whitespace-pre-line text-sm text-[color:var(--slate-light)]">{data.current?.body}</p>
          </div>
          <div className="glass-card mt-3 p-4 opacity-70">
            <div className="text-[10px] uppercase tracking-widest text-[color:var(--slate-light)]">Próximo</div>
            <h3 className="mt-1 font-display text-base leading-tight">{data.next?.title ?? "Fim da apresentação"}</h3>
            <p className="mt-1 whitespace-pre-line text-xs text-[color:var(--slate-light)]">{data.next?.body}</p>
          </div>
        </>
      )}
    </div>
  );
}
