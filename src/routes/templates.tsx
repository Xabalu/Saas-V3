import { createFileRoute } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { useState } from "react";
import { Plus, Trash2, Edit3, Check, X } from "lucide-react";
import { db, type Niche, type Template, type Slide } from "@/lib/db";

export const Route = createFileRoute("/templates")({
  head: () => ({
    meta: [
      { title: "Templates & Nichos — SaaS Método V3" },
      { name: "description", content: "Gerencie nichos de atuação, banco de perguntas e templates RN1/RN2." },
      { property: "og:title", content: "Templates & Nichos" },
      { property: "og:description", content: "Editor de nichos, perguntas e slides de apresentação." },
    ],
  }),
  component: TemplatesPage,
});

function TemplatesPage() {
  const [tab, setTab] = useState<"niches" | "templates">("niches");
  return (
    <div className="mx-auto max-w-[1400px] p-4 md:p-6">
      <div className="mb-4">
        <h1 className="font-display text-2xl font-bold md:text-3xl">Templates & Nichos</h1>
        <p className="mt-1 text-sm text-[color:var(--slate-light)]">Personalize apresentações e banco de perguntas por nicho.</p>
      </div>
      <div className="mb-4 flex gap-1 rounded-lg bg-[color:var(--navy-deep)] p-1 w-fit">
        <TabBtn active={tab === "niches"} onClick={() => setTab("niches")}>Nichos</TabBtn>
        <TabBtn active={tab === "templates"} onClick={() => setTab("templates")}>Templates</TabBtn>
      </div>
      {tab === "niches" ? <NichesManager /> : <TemplatesManager />}
    </div>
  );
}

function TabBtn({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} className={`rounded-md px-4 py-1.5 text-sm font-medium transition ${active ? "bg-[color:var(--navy-surface)] text-[color:var(--gold-accent)] shadow" : "text-[color:var(--slate-light)]"}`}>
      {children}
    </button>
  );
}

function NichesManager() {
  const niches = useLiveQuery(() => db.niches.toArray(), []) ?? [];
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const selected = niches.find((n) => n.id === selectedId) ?? niches[0];

  const addNiche = async () => {
    const id = await db.niches.add({ name: "Novo Nicho", description: "", questions: [], createdAt: Date.now() });
    setSelectedId(id as number);
  };

  return (
    <div className="grid gap-4 md:grid-cols-[280px_1fr]">
      <div className="glass-card p-3">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-xs font-semibold uppercase tracking-widest text-[color:var(--slate-light)]">Nichos</h3>
          <button className="btn-ghost !p-1.5" onClick={addNiche} aria-label="Novo nicho"><Plus className="size-4" /></button>
        </div>
        <div className="space-y-1">
          {niches.map((n) => (
            <button key={n.id} onClick={() => setSelectedId(n.id!)} className={`flex w-full items-center justify-between rounded-md px-3 py-2 text-left text-sm ${selected?.id === n.id ? "bg-[color:var(--navy-deep)] text-[color:var(--gold-accent)]" : "hover:bg-[color:var(--navy-deep)]"}`}>
              <span className="truncate">{n.name}</span>
              <span className="text-[10px] text-[color:var(--slate-light)]">{n.questions.length}</span>
            </button>
          ))}
        </div>
      </div>
      {selected && <NicheEditor niche={selected} />}
    </div>
  );
}

function NicheEditor({ niche }: { niche: Niche }) {
  const [n, setN] = useState<Niche>(niche);
  const dirty = JSON.stringify(n) !== JSON.stringify(niche);
  const save = async () => { await db.niches.update(niche.id!, n as any); };
  const del = async () => { if (confirm("Excluir nicho?")) await db.niches.delete(niche.id!); };
  const addQ = () => setN({ ...n, questions: [...n.questions, { id: crypto.randomUUID(), title: "Nova pergunta", text: "", active: true }] });
  return (
    <div className="glass-card p-4">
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
      <div className="mt-5 flex justify-between">
        <button className="btn-ghost inline-flex items-center gap-1.5 text-[color:var(--danger)]" onClick={del}><Trash2 className="size-4" /> Excluir Nicho</button>
        <button className="btn-gold inline-flex items-center gap-1.5" disabled={!dirty} onClick={save}><Check className="size-4" /> Salvar Alterações</button>
      </div>
    </div>
  );
}

function TemplatesManager() {
  const templates = useLiveQuery(() => db.templates.toArray(), []) ?? [];
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const selected = templates.find((t) => t.id === selectedId) ?? templates[0];

  const addTpl = async (type: "RN1" | "RN2") => {
    const id = await db.templates.add({ type, name: `Novo Template ${type}`, slides: [{ id: crypto.randomUUID(), title: "Novo slide", body: "" }], questionInsertAfterSlide: 1, createdAt: Date.now() });
    setSelectedId(id as number);
  };

  return (
    <div className="grid gap-4 md:grid-cols-[280px_1fr]">
      <div className="glass-card p-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold uppercase tracking-widest text-[color:var(--slate-light)]">Templates</h3>
          <div className="flex gap-1">
            <button className="btn-ghost !py-1 !px-2 text-[10px]" onClick={() => addTpl("RN1")}>+ RN1</button>
            <button className="btn-ghost !py-1 !px-2 text-[10px]" onClick={() => addTpl("RN2")}>+ RN2</button>
          </div>
        </div>
        <div className="space-y-1">
          {templates.map((t) => (
            <button key={t.id} onClick={() => setSelectedId(t.id!)} className={`flex w-full flex-col items-start rounded-md px-3 py-2 text-left ${selected?.id === t.id ? "bg-[color:var(--navy-deep)] text-[color:var(--gold-accent)]" : "hover:bg-[color:var(--navy-deep)]"}`}>
              <span className="text-[10px] uppercase tracking-widest text-[color:var(--slate-light)]">{t.type}</span>
              <span className="truncate text-sm font-medium">{t.name}</span>
            </button>
          ))}
        </div>
      </div>
      {selected && <TemplateEditor template={selected} />}
    </div>
  );
}

function TemplateEditor({ template }: { template: Template }) {
  const [t, setT] = useState<Template>(template);
  const dirty = JSON.stringify(t) !== JSON.stringify(template);
  const save = async () => { await db.templates.update(template.id!, t as any); };
  const del = async () => { if (confirm("Excluir template?")) await db.templates.delete(template.id!); };
  const addSlide = () => setT({ ...t, slides: [...t.slides, { id: crypto.randomUUID(), title: "Novo slide", body: "" }] });
  return (
    <div className="glass-card p-4">
      <div className="grid gap-3 md:grid-cols-3">
        <div className="md:col-span-2">
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[color:var(--slate-light)]">Nome</label>
          <input className="input-field" value={t.name} onChange={(e) => setT({ ...t, name: e.target.value })} />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[color:var(--slate-light)]">Inserir perguntas após slide #</label>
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
      <div className="mt-5 flex justify-between">
        <button className="btn-ghost inline-flex items-center gap-1.5 text-[color:var(--danger)]" onClick={del}><Trash2 className="size-4" /> Excluir</button>
        <button className="btn-gold inline-flex items-center gap-1.5" disabled={!dirty} onClick={save}><Check className="size-4" /> Salvar</button>
      </div>
    </div>
  );
}
