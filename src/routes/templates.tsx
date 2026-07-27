import { createFileRoute, Link } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Plus, Trash2, Check, MonitorPlay, Play, Pencil, Search, Eye } from "lucide-react";
import { db, type Template, type Niche } from "@/lib/db";

export const Route = createFileRoute("/templates")({
  head: () => ({
    meta: [
      { title: "Biblioteca de Templates — SaaS Método V3" },
      { name: "description", content: "Gerencie templates RN1 e RN2 com slides em alta fidelidade." },
      { property: "og:title", content: "Biblioteca de Templates" },
      { property: "og:description", content: "Templates de reunião RN1/RN2." },
    ],
  }),
  component: TemplatesPage,
});

function TemplatesPage() {
  const templates = useLiveQuery(() => db.templates.toArray(), []) ?? [];
  const niches = useLiveQuery(() => db.niches.toArray(), []) ?? [];
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<Template | null>(null);

  const filtered = templates.filter((t) => !q || t.name.toLowerCase().includes(q.toLowerCase()));

  const addTpl = async (type: "RN1" | "RN2") => {
    const id = await db.templates.add({
      type,
      name: `Novo Template ${type}`,
      slides: [{ id: crypto.randomUUID(), title: "Novo slide", body: "" }],
      questionInsertAfterSlide: 1,
      createdAt: Date.now(),
    });
    const created = await db.templates.get(id as number);
    if (created) setEditing(created);
  };

  return (
    <div className="mx-auto max-w-[1400px] p-4 md:p-6">
      <div className="glass-card mb-6 flex flex-wrap items-start justify-between gap-4 p-6">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold md:text-3xl">Templates de Reunião</h1>
          <p className="mt-1 max-w-2xl text-sm text-[color:var(--slate-light)]">Gerencie reuniões RN1 e RN2, anexando slides com apresentações em alta fidelidade.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={() => addTpl("RN1")} className="btn-ghost inline-flex items-center gap-1.5 text-xs">+ RN1</button>
          <button onClick={() => addTpl("RN2")} className="btn-gold inline-flex items-center gap-2"><Plus className="size-4" /> Criar Novo Template</button>
        </div>
      </div>

      <div className="relative mb-4">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[color:var(--slate-light)]" />
        <input className="input-field !pl-9" placeholder="Buscar por nome do template..." value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      <div className="stagger-children grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((t) => (
          <div key={t.id} className="glass-card group relative p-5 transition hover:border-[color:var(--border-glass)]">
            <div className="mb-3 flex items-start justify-between">
              <div className="grid size-10 place-items-center rounded-lg bg-[#8b5cf6]/15 text-[#a78bfa]">
                <MonitorPlay className="size-5" />
              </div>
              <div className="flex gap-1 opacity-0 transition group-hover:opacity-100">
                <Link to="/templates/$id/apresentar" params={{ id: String(t.id) }} className="grid size-8 place-items-center rounded-md border border-[color:var(--info)]/40 bg-[color:var(--info)]/10 text-[color:var(--info)] transition hover:bg-[color:var(--info)]/20" aria-label="Preview"><Eye className="size-3.5" /></Link>
                <button onClick={() => setEditing(t)} className="grid size-8 place-items-center rounded-md border border-[color:var(--border-card)] text-[color:var(--text-main)] transition hover:bg-[color:var(--navy-deep)]" aria-label="Editar"><Pencil className="size-3.5" /></button>
                <button onClick={async () => { if (confirm("Excluir template?")) await db.templates.delete(t.id!); }} className="grid size-8 place-items-center rounded-md border border-[color:var(--danger)]/40 bg-[color:var(--danger)]/10 text-[color:var(--danger)] transition hover:bg-[color:var(--danger)]/20" aria-label="Excluir"><Trash2 className="size-3.5" /></button>
              </div>
            </div>
            <div className="text-[10px] font-bold uppercase tracking-widest text-[color:var(--gold-accent)]">{t.type}</div>
            <h3 className="mt-1 font-display text-base font-bold leading-tight">{t.name}</h3>
            <p className="mt-1 text-xs text-[color:var(--slate-light)]">Nicho Vinculado: <span className="font-semibold text-[color:var(--text-main)]">Geral</span></p>
            <div className="mt-4 flex items-center justify-between border-t border-[color:var(--border-card)] pt-3">
              <span className="text-xs text-[color:var(--gold-accent)]">📚 {t.slides.length} Slides</span>
              <Link to="/templates/$id/apresentar" params={{ id: String(t.id) }} className="inline-flex items-center gap-1.5 rounded-md border border-[color:var(--info)]/50 bg-[color:var(--info)]/10 px-3 py-1.5 text-xs font-semibold text-[color:var(--info)] transition hover:bg-[color:var(--info)]/20">
                <Play className="size-3" /> Testar Apresentador
              </Link>
            </div>
          </div>
        ))}
        {filtered.length === 0 && (
          <div className="glass-card col-span-full p-10 text-center text-sm text-[color:var(--slate-light)]">Nenhum template encontrado.</div>
        )}
      </div>

      {editing && <TemplateEditorModal template={editing} niches={niches} onClose={() => setEditing(null)} />}
    </div>
  );
}

function TemplateEditorModal({ template, niches: _n, onClose }: { template: Template; niches: Niche[]; onClose: () => void }) {
  const [t, setT] = useState<Template>(template);
  const save = async () => { await db.templates.update(template.id!, t as any); onClose(); };
  const addSlide = () => setT({ ...t, slides: [...t.slides, { id: crypto.randomUUID(), title: "Novo slide", body: "" }] });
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
          <h3 className="font-display font-semibold">Editar Template</h3>
          <button className="btn-gold text-xs" onClick={save}><Check className="mr-1 inline size-4" /> Salvar</button>
        </div>
        <div className="max-h-[calc(92vh-58px)] overflow-y-auto p-5">
          <div className="grid gap-3 md:grid-cols-3">
            <div className="md:col-span-2">
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[color:var(--slate-light)]">Nome</label>
              <input className="input-field" value={t.name} onChange={(e) => setT({ ...t, name: e.target.value })} />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[color:var(--slate-light)]">Perguntas após slide #</label>
              <input type="number" min={0} max={t.slides.length} className="input-field" value={t.questionInsertAfterSlide} onChange={(e) => setT({ ...t, questionInsertAfterSlide: Number(e.target.value) })} />
            </div>
          </div>
          <div className="mt-5 mb-2 flex items-center justify-between">
            <h4 className="font-display text-sm font-semibold uppercase tracking-widest text-[color:var(--slate-light)]">Slides ({t.slides.length})</h4>
            <button className="btn-ghost inline-flex items-center gap-1.5 text-xs" onClick={addSlide}><Plus className="size-3.5" /> Slide</button>
          </div>
          <div className="space-y-2">
            {t.slides.map((s, i) => (
              <div key={s.id} className="rounded-md border border-[color:var(--border-card)] bg-[color:var(--navy-deep)] p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[color:var(--gold-accent)]">Slide {i + 1}</span>
                  <button className="text-[color:var(--slate-light)] hover:text-[color:var(--danger)]" onClick={() => setT({ ...t, slides: t.slides.filter((x) => x.id !== s.id) })}><Trash2 className="size-4" /></button>
                </div>
                <input className="input-field mb-2" placeholder="Título" value={s.title} onChange={(e) => { const sl = [...t.slides]; sl[i] = { ...s, title: e.target.value }; setT({ ...t, slides: sl }); }} />
                <textarea rows={3} className="input-field" placeholder="Conteúdo" value={s.body} onChange={(e) => { const sl = [...t.slides]; sl[i] = { ...s, body: e.target.value }; setT({ ...t, slides: sl }); }} />
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
