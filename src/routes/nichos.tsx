import { createFileRoute } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Plus, Trash2, Check, Search, BookOpen, Pencil } from "lucide-react";
import { db, type Niche } from "@/lib/db";

export const Route = createFileRoute("/nichos")({
  head: () => ({
    meta: [
      { title: "Banco de Nichos — SaaS Método V3" },
      { name: "description", content: "Gerencie nichos estratégicos com perguntas RN1/RN2." },
      { property: "og:title", content: "Banco de Nichos" },
      { property: "og:description", content: "Cadastre nichos e perguntas de qualificação." },
    ],
  }),
  component: NichosPage,
});

function NichosPage() {
  const niches = useLiveQuery(() => db.niches.toArray(), []) ?? [];
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<Niche | null>(null);

  const filtered = niches.filter((n) => !q || n.name.toLowerCase().includes(q.toLowerCase()) || n.description?.toLowerCase().includes(q.toLowerCase()));

  const addNiche = async () => {
    const id = await db.niches.add({ name: "Novo Nicho", description: "", questions: [], createdAt: Date.now() });
    const created = await db.niches.get(id as number);
    if (created) setEditing(created);
  };

  return (
    <div className="mx-auto max-w-[1400px] p-4 md:p-6">
      <div className="glass-card mb-6 flex flex-wrap items-start justify-between gap-4 p-6">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold md:text-3xl">Banco de Nichos</h1>
          <p className="mt-1 max-w-2xl text-sm text-[color:var(--slate-light)]">Gerencie e crie nichos estratégicos com extração automática de perguntas via Markdown para qualificações RN1/RN2.</p>
        </div>
        <button onClick={addNiche} className="btn-gold inline-flex items-center gap-2">
          <Plus className="size-4" /> Criar Novo Nicho
        </button>
      </div>

      <div className="relative mb-4">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[color:var(--slate-light)]" />
        <input className="input-field !pl-9" placeholder="Buscar por nome ou descrição do nicho..." value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      <div className="stagger-children grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((n) => (
          <div key={n.id} className="glass-card group relative p-5 transition hover:border-[color:var(--border-glass)]">
            <div className="mb-3 flex items-start justify-between">
              <div className="grid size-10 place-items-center rounded-lg bg-[color:var(--info)]/15 text-[color:var(--info)]">
                <BookOpen className="size-5" />
              </div>
              <div className="flex gap-1 opacity-0 transition group-hover:opacity-100">
                <button onClick={() => setEditing(n)} className="grid size-8 place-items-center rounded-md border border-[color:var(--border-card)] text-[color:var(--info)] transition hover:bg-[color:var(--info)]/10" aria-label="Editar"><Pencil className="size-3.5" /></button>
                <button onClick={async () => { if (confirm("Excluir nicho?")) await db.niches.delete(n.id!); }} className="grid size-8 place-items-center rounded-md border border-[color:var(--danger)]/40 bg-[color:var(--danger)]/10 text-[color:var(--danger)] transition hover:bg-[color:var(--danger)]/20" aria-label="Excluir"><Trash2 className="size-3.5" /></button>
              </div>
            </div>
            <h3 className="font-display text-base font-bold leading-tight">{n.name}</h3>
            <p className="mt-1 line-clamp-2 text-xs text-[color:var(--slate-light)]">{n.description || "Sem descrição cadastrada."}</p>
            <div className="mt-4 flex flex-wrap gap-2 border-t border-[color:var(--border-card)] pt-3">
              <Chip color="gold">{n.questions.length} Perguntas</Chip>
              <Chip color="success">{n.questions.filter((q) => q.active).length} Ativas</Chip>
              <Chip color="info">Roteiro</Chip>
            </div>
          </div>
        ))}
        {filtered.length === 0 && (
          <div className="glass-card col-span-full p-10 text-center text-sm text-[color:var(--slate-light)]">Nenhum nicho encontrado.</div>
        )}
      </div>

      {editing && <NicheEditorModal niche={editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function Chip({ color, children }: { color: "gold" | "success" | "info"; children: React.ReactNode }) {
  const map = { gold: "var(--gold-accent)", success: "var(--success)", info: "var(--info)" } as const;
  return (
    <span className="inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold" style={{ borderColor: `${map[color]}55`, color: map[color], background: `${map[color]}15` }}>{children}</span>
  );
}

function NicheEditorModal({ niche, onClose }: { niche: Niche; onClose: () => void }) {
  const [n, setN] = useState<Niche>(niche);
  const save = async () => { await db.niches.update(niche.id!, n as any); onClose(); };
  const addQ = () => setN({ ...n, questions: [...n.questions, { id: crypto.randomUUID(), title: "Nova pergunta", text: "", active: true }] });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [onClose]);
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-[90] grid min-h-dvh place-items-center overflow-y-auto bg-[color:var(--modal-backdrop)] p-3 backdrop-blur-sm sm:p-4 animate-tab-in" onClick={onClose}>
      <div className="glass-card animate-scale-in max-h-[calc(100dvh-2rem)] w-full max-w-3xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-[color:var(--border-card)] px-5 py-3">
          <h3 className="font-display font-semibold">Editar Nicho</h3>
          <button className="btn-gold text-xs" onClick={save}><Check className="mr-1 inline size-4" /> Salvar</button>
        </div>
        <div className="max-h-[calc(92vh-58px)] overflow-y-auto p-5">
          <div className="grid gap-3 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[color:var(--slate-light)]">Nome</label>
              <input className="input-field" value={n.name} onChange={(e) => setN({ ...n, name: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[color:var(--slate-light)]">Descrição</label>
              <input className="input-field" value={n.description ?? ""} onChange={(e) => setN({ ...n, description: e.target.value })} />
            </div>
          </div>
          <div className="mt-5 mb-2 flex items-center justify-between">
            <h4 className="font-display text-sm font-semibold uppercase tracking-widest text-[color:var(--slate-light)]">Banco de Perguntas</h4>
            <button className="btn-ghost inline-flex items-center gap-1.5 text-xs" onClick={addQ}><Plus className="size-3.5" /> Pergunta</button>
          </div>
          <div className="space-y-2">
            {n.questions.map((q, i) => (
              <div key={q.id} className="rounded-md border border-[color:var(--border-card)] bg-[color:var(--navy-deep)] p-3">
                <div className="flex items-center gap-2">
                  <input type="checkbox" checked={q.active} onChange={(e) => { const qs = [...n.questions]; qs[i] = { ...q, active: e.target.checked }; setN({ ...n, questions: qs }); }} className="size-4 accent-[color:var(--gold-accent)]" />
                  <input className="input-field !py-1.5" value={q.title} onChange={(e) => { const qs = [...n.questions]; qs[i] = { ...q, title: e.target.value }; setN({ ...n, questions: qs }); }} />
                  <button className="text-[color:var(--slate-light)] hover:text-[color:var(--danger)]" onClick={() => setN({ ...n, questions: n.questions.filter((x) => x.id !== q.id) })}><Trash2 className="size-4" /></button>
                </div>
                <textarea rows={2} className="input-field mt-2 !py-1.5" placeholder="Texto exibido no slide" value={q.text} onChange={(e) => { const qs = [...n.questions]; qs[i] = { ...q, text: e.target.value }; setN({ ...n, questions: qs }); }} />
              </div>
            ))}
            {n.questions.length === 0 && <p className="rounded-md border border-dashed border-[color:var(--border-card)] p-6 text-center text-sm text-[color:var(--slate-light)]">Nenhuma pergunta ainda.</p>}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
