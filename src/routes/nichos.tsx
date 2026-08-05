import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { Plus, Trash2, Check, Search, BookOpen, Pencil, FileCode2, ListChecks, ArrowUp, ArrowDown, Wand2, AlertCircle } from "lucide-react";
import { type Niche, type NicheQuestion } from "@/lib/db";
import { useNiches, useCreateNiche, useUpdateNiche, useDeleteNiche } from "@/hooks/use-turso";
import { useDialogs } from "@/components/app-dialogs";
import { parseNicheMarkdown, serializeNicheMarkdown, slugify, SLUG_REGEX } from "@/lib/niche-markdown";

export const Route = createFileRoute("/nichos")({
  head: () => ({
    meta: [
      { title: "Banco de Nichos — SaaS Método V3" },
      { name: "description", content: "Gerencie nichos estratégicos com perguntas RN1/RN2 geradas por Markdown." },
      { property: "og:title", content: "Banco de Nichos" },
      { property: "og:description", content: "Cadastre nichos, instruções de sistema e perguntas de qualificação." },
    ],
  }),
  component: NichosPage,
});

function NichosPage() {
  const { confirm, notify } = useDialogs();
  const { data: niches = [] } = useNiches();
  const createNicheMut = useCreateNiche();
  const deleteNicheMut = useDeleteNiche();
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<Niche | null>(null);
  const [isAdding, setIsAdding] = useState(false);

  const filtered = niches.filter(
    (n) =>
      !q ||
      n.name.toLowerCase().includes(q.toLowerCase()) ||
      n.slug?.toLowerCase().includes(q.toLowerCase()) ||
      n.description?.toLowerCase().includes(q.toLowerCase())
  );

  const addNiche = async () => {
    if (isAdding) return;
    setIsAdding(true);
    const now = Date.now();
    const draft: Omit<Niche, "id"> = {
      name: "Novo Nicho",
      slug: `novo-nicho-${String(now).slice(-4)}`,
      description: "",
      rawMarkdown: "",
      systemInstructions: "",
      questions: [],
      createdAt: now,
      updatedAt: now,
    };
    try {
      const id = await createNicheMut.mutateAsync(draft);
      setEditing({ ...draft, id: String(id) } as Niche);
      notify({ title: "Nicho criado", description: "Edite as informações e salve.", tone: "success" });
    } catch (err: any) {
      notify({ title: "Erro ao criar nicho", description: err?.message ?? "Falha na comunicação.", tone: "danger" });
    } finally {
      setIsAdding(false);
    }
  };

  const handleDeleteNiche = async (n: Niche) => {
    const ok = await confirm({
      title: `Excluir o nicho "${n.name}"?`,
      description: "As perguntas cadastradas nesse nicho serão removidas das apresentações. Esta ação não pode ser desfeita.",
      confirmLabel: "Excluir nicho",
      tone: "danger",
    });
    if (!ok) return;
    try {
      await deleteNicheMut.mutateAsync(String(n.id!));
      notify({ title: "Nicho excluído", description: n.name, tone: "success" });
    } catch (err: any) {
      notify({ title: "Erro ao excluir nicho", description: err?.message ?? "Falha ao remover do banco.", tone: "danger" });
    }
  };

  return (
    <div className="mx-auto max-w-[1400px] p-4 md:p-6">
      <div className="glass-card mb-6 flex flex-wrap items-start justify-between gap-4 p-6">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold md:text-3xl">Banco de Nichos</h1>
          <p className="mt-1 max-w-2xl text-sm text-[color:var(--slate-light)]">
            Gerencie e crie nichos estratégicos com extração automática de perguntas via Markdown para qualificações RN1/RN2.
          </p>
        </div>
        <button onClick={addNiche} disabled={isAdding} className="btn-gold inline-flex items-center gap-2 disabled:opacity-50">
          <Plus className="size-4" /> {isAdding ? "Criando…" : "Criar Novo Nicho"}
        </button>
      </div>

      <div className="relative mb-4">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[color:var(--slate-light)]" />
        <input className="input-field !pl-9" placeholder="Buscar por nome, slug ou descrição do nicho..." value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      <div className="stagger-children grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((n) => (
          <div key={n.id} className="glass-card group relative p-5 transition hover:border-[color:var(--border-glass)]">
            <div className="mb-3 flex items-start justify-between">
              <div className="grid size-10 place-items-center rounded-lg bg-[color:var(--info)]/15 text-[color:var(--info)]">
                <BookOpen className="size-5" />
              </div>
              <div className="flex gap-1 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
                <button onClick={() => setEditing(n)} className="grid size-8 place-items-center rounded-md border border-[color:var(--border-card)] text-[color:var(--info)] transition hover:bg-[color:var(--info)]/10" aria-label={`Editar ${n.name}`}>
                  <Pencil className="size-3.5" />
                </button>
                <button
                  onClick={() => handleDeleteNiche(n)}
                  className="grid size-8 place-items-center rounded-md border border-[color:var(--danger)]/40 bg-[color:var(--danger)]/10 text-[color:var(--danger)] transition hover:bg-[color:var(--danger)]/20"
                  aria-label={`Excluir ${n.name}`}
                >
                  <Trash2 className="size-3.5" />
                </button>
              </div>
            </div>
            <h3 className="font-display text-base font-bold leading-tight">{n.name}</h3>
            <code className="mt-1 block text-[11px] text-[color:var(--gold-accent)]">/{n.slug}</code>
            <p className="mt-1 line-clamp-2 text-xs text-[color:var(--slate-light)]">{n.description || "Sem descrição cadastrada."}</p>
            <div className="mt-4 flex flex-wrap gap-2 border-t border-[color:var(--border-card)] pt-3">
              <Chip color="gold">{n.questions.length} Perguntas</Chip>
              <Chip color="success">{n.questions.filter((x) => x.enabled).length} Ativas</Chip>
              <Chip color="info">{n.systemInstructions ? "Com instruções" : "Roteiro"}</Chip>
            </div>
          </div>
        ))}
        {filtered.length === 0 && <div className="glass-card col-span-full p-10 text-center text-sm text-[color:var(--slate-light)]">Nenhum nicho encontrado.</div>}
      </div>

      {editing && <NicheEditorModal niche={editing} allNiches={niches} onClose={() => setEditing(null)} />}
    </div>
  );
}

function Chip({ color, children }: { color: "gold" | "success" | "info"; children: React.ReactNode }) {
  const map = { gold: "var(--gold-accent)", success: "var(--success)", info: "var(--info)" } as const;
  return (
    <span className="inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-semibold" style={{ borderColor: `${map[color]}55`, color: map[color], background: `${map[color]}15` }}>
      {children}
    </span>
  );
}

const MD_PLACEHOLDER = `# SLIDE 1: DIRETRIZES
Instruções do sistema: foco em ticket médio elevado; não abordar convênios.

---

# SLIDE 2: PERGUNTAS DE ESTRUTURA

## PERGUNTA 1 — Qual o faturamento médio mensal da clínica?
Qual o ticket médio dos tratamentos mais vendidos?

---

## PERGUNTA 2: Quantos contatos chegam por dia?
Existe uma secretária dedicada para pré-atendimento?`;

function reindex(qs: NicheQuestion[]): NicheQuestion[] {
  return qs.map((q, i) => ({ ...q, order: i, questionNumber: i + 1 }));
}

function NicheEditorModal({ niche, allNiches, onClose }: { niche: Niche; allNiches: Niche[]; onClose: () => void }) {
  const { confirm, notify } = useDialogs();
  const [n, setN] = useState<Niche>({ ...niche, questions: reindex(niche.questions ?? []) });
  const [tab, setTab] = useState<"markdown" | "questions">("markdown");
  const [md, setMd] = useState(niche.rawMarkdown || serializeNicheMarkdown(niche.questions ?? [], niche.systemInstructions ?? ""));
  const [slugTouched, setSlugTouched] = useState(Boolean(niche.slug));
  const [isDirty, setIsDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  const confirmClose = async () => {
    if (isDirty) {
      const ok = await confirm({
        title: "Descartar alterações não salvas?",
        description: "Você tem edições não salvas neste nicho. Se sair agora, elas serão perdidas.",
        confirmLabel: "Descartar",
        tone: "danger",
      });
      if (!ok) return;
    }
    onClose();
  };

  const errors = useMemo(() => {
    const e: string[] = [];
    if (!n.name.trim()) e.push("O nome é obrigatório.");
    if (n.name.length > 100) e.push("O nome deve ter no máximo 100 caracteres.");
    if (!n.slug.trim()) e.push("O slug é obrigatório.");
    else if (!SLUG_REGEX.test(n.slug)) e.push("O slug aceita apenas letras minúsculas, números e hífens.");
    else if (allNiches.some((x) => String(x.id) !== String(niche.id) && x.slug.trim().toLowerCase() === n.slug.trim().toLowerCase())) e.push("Já existe outro nicho com este slug.");
    return e;
  }, [n, allNiches, niche.id]);

  const applyMarkdown = () => {
    const parsed = parseNicheMarkdown(md, n.questions);
    setN({ ...n, questions: parsed.questions, systemInstructions: parsed.systemInstructions, rawMarkdown: md });
    setIsDirty(true);
    setTab("questions");
  };

  const updateNicheMut = useUpdateNiche();

  const save = async () => {
    if (errors.length || saving) return;
    setSaving(true);
    try {
      let finalQuestions: NicheQuestion[];
      let finalSystemInstructions: string;
      let finalRawMarkdown: string;

      if (tab === "markdown") {
        const parsed = parseNicheMarkdown(md, n.questions);
        finalQuestions = reindex(parsed.questions.length > 0 ? parsed.questions : n.questions);
        finalSystemInstructions = parsed.systemInstructions || (n.systemInstructions ?? "");
        finalRawMarkdown = md;
      } else {
        finalQuestions = reindex(n.questions);
        finalSystemInstructions = n.systemInstructions ?? "";
        finalRawMarkdown = serializeNicheMarkdown(finalQuestions, finalSystemInstructions);
      }

      await updateNicheMut.mutateAsync({
        id: String(niche.id!),
        patch: {
          name: n.name.trim(),
          slug: n.slug.trim(),
          description: n.description ?? "",
          systemInstructions: finalSystemInstructions,
          rawMarkdown: finalRawMarkdown,
          questions: finalQuestions,
          updatedAt: Date.now(),
        },
      });
      notify({ title: "Nicho salvo com sucesso", tone: "success" });
      onClose();
    } catch (err: any) {
      notify({ title: "Erro ao salvar nicho", description: err?.message ?? "Tente novamente.", tone: "danger" });
    } finally {
      setSaving(false);
    }
  };

  const addQ = () => {
    setN({ ...n, questions: reindex([...n.questions, { id: crypto.randomUUID(), title: "Nova pergunta", body: "", enabled: true, order: n.questions.length, questionNumber: n.questions.length + 1 }]) });
    setIsDirty(true);
  };

  const move = (i: number, dir: -1 | 1) => {
    const qs = [...n.questions];
    const j = i + dir;
    if (j < 0 || j >= qs.length) return;
    [qs[i], qs[j]] = [qs[j], qs[i]];
    setN({ ...n, questions: reindex(qs) });
    setIsDirty(true);
  };

  const patchQ = (i: number, patch: Partial<NicheQuestion>) => {
    const qs = [...n.questions];
    qs[i] = { ...qs[i], ...patch };
    setN({ ...n, questions: qs });
    setIsDirty(true);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !saving) void confirmClose();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [isDirty, saving]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-[90] grid min-h-dvh place-items-center overflow-y-auto bg-[color:var(--modal-backdrop)] p-3 backdrop-blur-sm sm:p-4 animate-tab-in" onClick={() => void confirmClose()}>
      <div className="glass-card animate-scale-in max-h-[calc(100dvh-2rem)] w-full max-w-4xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-[color:var(--border-card)] px-5 py-3">
          <h3 className="font-display font-semibold">Editar Nicho</h3>
          <button className="btn-gold text-xs disabled:opacity-40" onClick={save} disabled={errors.length > 0 || saving}>
            <Check className="mr-1 inline size-4" /> {saving ? "Salvando…" : "Salvar"}
          </button>
        </div>

        <div className="max-h-[calc(100dvh-8rem)] overflow-y-auto p-5">
          <div className="grid gap-3 md:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[color:var(--slate-light)]">Nome *</label>
              <input
                className="input-field"
                maxLength={100}
                value={n.name}
                onChange={(e) => {
                  const name = e.target.value;
                  setN({ ...n, name, slug: slugTouched ? n.slug : slugify(name) });
                  setIsDirty(true);
                }}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[color:var(--slate-light)]">Slug *</label>
              <div className="flex gap-1.5">
                <input
                  className="input-field"
                  maxLength={100}
                  value={n.slug}
                  onChange={(e) => {
                    setSlugTouched(true);
                    setN({ ...n, slug: e.target.value });
                    setIsDirty(true);
                  }}
                />
                <button className="btn-ghost px-2" title="Gerar slug a partir do nome" onClick={() => { setN({ ...n, slug: slugify(n.name) }); setIsDirty(true); }}>
                  <Wand2 className="size-4" />
                </button>
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[color:var(--slate-light)]">Descrição</label>
              <input className="input-field" value={n.description ?? ""} onChange={(e) => { setN({ ...n, description: e.target.value }); setIsDirty(true); }} />
            </div>
          </div>

          {errors.length > 0 && (
            <ul className="mt-3 space-y-1 rounded-md border border-[color:var(--danger)]/40 bg-[color:var(--danger)]/10 p-3 text-xs text-[color:var(--danger)]">
              {errors.map((e) => (
                <li key={e} className="flex items-center gap-1.5">
                  <AlertCircle className="size-3.5 shrink-0" /> {e}
                </li>
              ))}
            </ul>
          )}

          <div className="mt-5 flex items-center gap-1 border-b border-[color:var(--border-card)]">
            <TabBtn active={tab === "markdown"} onClick={() => setTab("markdown")} icon={<FileCode2 className="size-3.5" />}>
              Markdown
            </TabBtn>
            <TabBtn active={tab === "questions"} onClick={() => setTab("questions")} icon={<ListChecks className="size-3.5" />}>
              Perguntas ({n.questions.length})
            </TabBtn>
          </div>

          {tab === "markdown" ? (
            <div className="animate-tab-in mt-4">
              <p className="mb-2 text-xs text-[color:var(--slate-light)]">
                Separe blocos com <code className="text-[color:var(--gold-accent)]">---</code>, use <code className="text-[color:var(--gold-accent)]">## PERGUNTA n — Título</code> para cada pergunta e blocos com
                “Instruções do sistema / regras de renderização / idioma / acessibilidade” viram diretrizes. Linhas <code className="text-[color:var(--gold-accent)]">#&nbsp;SLIDE</code> são ignoradas.
              </p>
              <textarea rows={14} className="input-field font-mono !text-xs leading-relaxed" placeholder={MD_PLACEHOLDER} value={md} onChange={(e) => { setMd(e.target.value); setIsDirty(true); }} />
              <div className="mt-2 flex items-center justify-between">
                <span className="text-xs text-[color:var(--slate-light)]">{parseNicheMarkdown(md).questions.length} pergunta(s) detectada(s)</span>
                <button className="btn-ghost inline-flex items-center gap-1.5 text-xs" onClick={applyMarkdown}>
                  <Wand2 className="size-3.5" /> Extrair perguntas
                </button>
              </div>
            </div>
          ) : (
            <div className="animate-tab-in mt-4">
              <div className="mb-2 flex items-center justify-between">
                <h4 className="font-display text-sm font-semibold uppercase tracking-widest text-[color:var(--slate-light)]">Banco de Perguntas</h4>
                <div className="flex gap-1.5">
                  <button className="btn-ghost inline-flex items-center gap-1.5 text-xs" onClick={() => setMd(serializeNicheMarkdown(n.questions, n.systemInstructions ?? ""))} title="Regerar o Markdown a partir das perguntas">
                    <FileCode2 className="size-3.5" /> Sincronizar MD
                  </button>
                  <button className="btn-ghost inline-flex items-center gap-1.5 text-xs" onClick={addQ}>
                    <Plus className="size-3.5" /> Pergunta
                  </button>
                </div>
              </div>
              <div className="space-y-2">
                {n.questions.map((q, i) => (
                  <div key={q.id} className="rounded-md border border-[color:var(--border-card)] bg-[color:var(--navy-deep)] p-3">
                    <div className="flex items-center gap-2">
                      <span className="grid size-6 shrink-0 place-items-center rounded bg-[color:var(--gold-accent)]/15 text-[10px] font-bold text-[color:var(--gold-accent)]">{q.questionNumber}</span>
                      <input type="checkbox" checked={q.enabled} onChange={(e) => patchQ(i, { enabled: e.target.checked })} className="size-4 accent-[color:var(--gold-accent)]" aria-label="Pergunta ativa" />
                      <input className="input-field !py-1.5" value={q.title} onChange={(e) => patchQ(i, { title: e.target.value })} />
                      <button className="text-[color:var(--slate-light)] hover:text-[color:var(--gold-accent)] disabled:opacity-30" disabled={i === 0} onClick={() => move(i, -1)} aria-label="Mover para cima">
                        <ArrowUp className="size-4" />
                      </button>
                      <button className="text-[color:var(--slate-light)] hover:text-[color:var(--gold-accent)] disabled:opacity-30" disabled={i === n.questions.length - 1} onClick={() => move(i, 1)} aria-label="Mover para baixo">
                        <ArrowDown className="size-4" />
                      </button>
                      <button className="text-[color:var(--slate-light)] hover:text-[color:var(--danger)]" onClick={() => setN({ ...n, questions: reindex(n.questions.filter((x) => x.id !== q.id)) })} aria-label="Excluir pergunta">
                        <Trash2 className="size-4" />
                      </button>
                    </div>
                    <textarea rows={2} className="input-field mt-2 !py-1.5" placeholder="Texto exibido no slide" value={q.body} onChange={(e) => patchQ(i, { body: e.target.value })} />
                  </div>
                ))}
                {n.questions.length === 0 && (
                  <p className="rounded-md border border-dashed border-[color:var(--border-card)] p-6 text-center text-sm text-[color:var(--slate-light)]">Nenhuma pergunta ainda — cole o Markdown na aba anterior ou adicione manualmente.</p>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}

function TabBtn({ active, onClick, icon, children }: { active: boolean; onClick: () => void; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={`-mb-px inline-flex items-center gap-1.5 border-b-2 px-3 py-2 text-xs font-semibold transition ${
        active ? "border-[color:var(--gold-accent)] text-[color:var(--gold-accent)]" : "border-transparent text-[color:var(--slate-light)] hover:text-[color:var(--text-primary)]"
      }`}
    >
      {icon}
      {children}
    </button>
  );
}
