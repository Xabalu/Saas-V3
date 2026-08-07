import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Plus, Trash2, Check, MonitorPlay, Play, Pencil, Search, Eye, FileUp, AlertCircle, Star } from "lucide-react";
import { type Template, type Niche } from "@/lib/db";
import { compressImageDataUrl } from "@/lib/image-utils";
import { useTemplates, useTemplate, useNiches, useCreateTemplate, useUpdateTemplate, useDeleteTemplate, useSaveTemplateSlidesChunk } from "@/hooks/use-turso";
import { useDialogs } from "@/components/app-dialogs";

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
  const { confirm, notify } = useDialogs();
  const { data: templates = [] } = useTemplates();
  const { data: niches = [] } = useNiches();
  const createTemplateMut = useCreateTemplate();
  const updateTemplateMut = useUpdateTemplate();
  const deleteTemplateMut = useDeleteTemplate();
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<Template | null>(null);
  const [autoImport, setAutoImport] = useState(false);
  const [actionPendingId, setActionPendingId] = useState<string | null>(null);

  const filtered = templates.filter((t) => !q || t.name.toLowerCase().includes(q.toLowerCase()));

  const addTpl = async (type: "RN1" | "RN2") => {
    if (actionPendingId) return;
    setActionPendingId("new");
    const draft: Omit<Template, "id"> = {
      type,
      name: `Novo Template ${type}`,
      slides: [{ id: crypto.randomUUID(), title: "Novo slide", body: "", index: 1 }],
      questionInsertAfterSlide: 1,
      createdAt: Date.now(),
    };
    try {
      const id = await createTemplateMut.mutateAsync(draft);
      setAutoImport(true);
      setEditing({ ...draft, id: String(id) } as Template);
      notify({ title: "Novo template criado", tone: "success" });
    } catch (err: any) {
      notify({ title: "Erro ao criar template", description: err?.message ?? "Falha na comunicação com o banco.", tone: "danger" });
    } finally {
      setActionPendingId(null);
    }
  };

  const setDefaultTpl = async (t: Template) => {
    if (actionPendingId) return;
    setActionPendingId(String(t.id!));
    try {
      const next = !t.isDefault;
      if (next) {
        const sameType = templates.filter((x) => x.type === t.type && x.isDefault && x.id !== t.id);
        if (sameType.length > 0) {
          await Promise.all(
            sameType.map((st) => updateTemplateMut.mutateAsync({ id: String(st.id!), patch: { isDefault: false } }))
          );
        }
      }
      await updateTemplateMut.mutateAsync({ id: String(t.id!), patch: { isDefault: next } });
      notify({ title: next ? "Template definido como padrão" : "Padrão removido", description: t.name, tone: "gold" });
    } catch (err: any) {
      notify({ title: "Erro ao atualizar padrão", description: err?.message ?? "Falha no banco de dados.", tone: "danger" });
    } finally {
      setActionPendingId(null);
    }
  };

  const handleDeleteTemplate = async (t: Template) => {
    if (actionPendingId) return;
    const ok = await confirm({
      title: `Excluir o template "${t.name}"?`,
      description: `${t.slides.length} slide(s) serão removidos. Esta ação não pode ser desfeita.`,
      confirmLabel: "Excluir template",
      tone: "danger",
    });
    if (!ok) return;
    setActionPendingId(String(t.id!));
    try {
      await deleteTemplateMut.mutateAsync(String(t.id!));
      notify({ title: "Template excluído", description: t.name, tone: "success" });
    } catch (err: any) {
      notify({ title: "Erro ao excluir template", description: err?.message ?? "Falha ao remover do banco.", tone: "danger" });
    } finally {
      setActionPendingId(null);
    }
  };

  return (
    <div className="mx-auto max-w-[1400px] p-4 md:p-6">
      <div className="glass-card mb-6 flex flex-wrap items-start justify-between gap-4 p-6">
        <div className="min-w-0">
          <h1 className="font-display text-2xl font-bold md:text-3xl">Templates de Reunião</h1>
          <p className="mt-1 max-w-2xl text-sm text-[color:var(--slate-light)]">Gerencie reuniões RN1 e RN2, anexando slides com apresentações em alta fidelidade.</p>
        </div>
        <div className="flex gap-2">
          <NewTemplateDropdown onPick={addTpl} />
        </div>
      </div>

      <div className="relative mb-4">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[color:var(--slate-light)]" />
        <input className="input-field !pl-9" placeholder="Buscar por nome do template..." value={q} onChange={(e) => setQ(e.target.value)} />
      </div>

      <div className="stagger-children grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {filtered.map((t, ti) => (
          <div key={t.id ?? `tpl-${ti}`} className="glass-card group relative p-5 transition hover:border-[color:var(--border-glass)]">

            <div className="mb-3 flex items-start justify-between">
              <div className="grid size-10 place-items-center rounded-lg bg-[#8b5cf6]/15 text-[#a78bfa]">
                <MonitorPlay className="size-5" />
              </div>
              <div className="flex gap-1">
                <button
                  onClick={() => setDefaultTpl(t)}
                  disabled={actionPendingId === String(t.id!)}
                  title={t.isDefault ? `Template padrão de ${t.type}` : `Definir como padrão de ${t.type}`}
                  aria-pressed={!!t.isDefault}
                  aria-label={t.isDefault ? "Template padrão" : "Definir como padrão"}
                  className={`grid size-8 place-items-center rounded-md border transition disabled:opacity-50 ${
                    t.isDefault
                      ? "border-[color:var(--gold-accent)] bg-[color:var(--gold-accent)]/15 text-[color:var(--gold-accent)]"
                      : "border-[color:var(--border-card)] text-[color:var(--slate-light)] opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100 hover:text-[color:var(--gold-accent)]"
                  }`}
                >
                  <Star className={`size-3.5 ${t.isDefault ? "fill-current" : ""}`} />
                </button>
                <div className="flex gap-1 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100 sm:focus-within:opacity-100">
                  <Link to="/apresentacao/$id" params={{ id: String(t.id) }} className="grid size-8 place-items-center rounded-md border border-[color:var(--info)]/40 bg-[color:var(--info)]/10 text-[color:var(--info)] transition hover:bg-[color:var(--info)]/20" aria-label="Preview"><Eye className="size-3.5" /></Link>
                  <button onClick={() => setEditing(t)} className="grid size-8 place-items-center rounded-md border border-[color:var(--border-card)] text-[color:var(--text-main)] transition hover:bg-[color:var(--navy-deep)]" aria-label="Editar"><Pencil className="size-3.5" /></button>
                  <button disabled={actionPendingId === String(t.id!)} onClick={() => handleDeleteTemplate(t)} className="grid size-8 place-items-center rounded-md border border-[color:var(--danger)]/40 bg-[color:var(--danger)]/10 text-[color:var(--danger)] transition hover:bg-[color:var(--danger)]/20 disabled:opacity-50" aria-label="Excluir"><Trash2 className="size-3.5" /></button>
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold uppercase tracking-widest text-[color:var(--gold-accent)]">{t.type}</span>
              {t.isDefault && <span className="rounded-full border border-[color:var(--gold-accent)]/40 bg-[color:var(--gold-accent)]/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-widest text-[color:var(--gold-accent)]">Padrão</span>}
            </div>
            <h3 className="mt-1 font-display text-base font-bold leading-tight">{t.name}</h3>
            <p className="mt-1 truncate text-xs text-[color:var(--slate-light)]" title={t.sourceFileName ?? undefined}>
              {t.sourceFileName ? <>Arquivo: <span className="font-semibold text-[color:var(--text-main)]">{t.sourceFileName}</span></> : "Sem arquivo importado"}
            </p>
            <div className="mt-4 flex items-center justify-between border-t border-[color:var(--border-card)] pt-3">
              <span className="text-xs text-[color:var(--gold-accent)]">📚 {t.slides.length} Slides</span>
              <Link to="/apresentacao/$id" params={{ id: String(t.id) }} className="inline-flex items-center gap-1.5 rounded-md border border-[color:var(--info)]/50 bg-[color:var(--info)]/10 px-3 py-1.5 text-xs font-semibold text-[color:var(--info)] transition hover:bg-[color:var(--info)]/20">
                <Play className="size-3" /> Testar Apresentador
              </Link>
            </div>
          </div>
        ))}

        {filtered.length === 0 && (
          <div className="glass-card col-span-full p-10 text-center text-sm text-[color:var(--slate-light)]">Nenhum template encontrado.</div>
        )}
      </div>

      {editing && (
        <TemplateEditorModal
          template={editing}
          niches={niches}
          autoImport={autoImport}
          onClose={() => { setEditing(null); setAutoImport(false); }}
        />
      )}
    </div>
  );
}

function NewTemplateDropdown({ onPick }: { onPick: (type: "RN1" | "RN2") => void }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="relative" ref={ref}>
      <button className="btn-gold inline-flex items-center gap-2" onClick={() => setOpen((v) => !v)}>
        <Plus className="size-4" /> Criar Novo Template
      </button>
      {open && (
        <div className="absolute right-0 z-30 mt-2 w-56 overflow-hidden rounded-md border border-[color:var(--border-card)] bg-[color:var(--navy-surface)] shadow-xl">
          <button className="w-full px-4 py-2.5 text-left text-sm hover:bg-[color:var(--navy-deep)]" onClick={() => { onPick("RN1"); setOpen(false); }}>
            Reunião RN1 (Diagnóstico)
          </button>
          <button className="w-full px-4 py-2.5 text-left text-sm hover:bg-[color:var(--navy-deep)]" onClick={() => { onPick("RN2"); setOpen(false); }}>
            Reunião RN2 (Proposta)
          </button>
        </div>
      )}
    </div>
  );
}

function TemplateEditorModal({ template, niches: _n, autoImport, onClose }: { template: Template; niches: Niche[]; autoImport?: boolean; onClose: () => void }) {
  const { confirm, notify } = useDialogs();
  const [t, setT] = useState<Template>(template);
  const [busy, setBusy] = useState<{ done: number; total: number } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [slidesDirty, setSlidesDirty] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const updateTemplateMut = useUpdateTemplate();
  const saveSlidesChunkMut = useSaveTemplateSlidesChunk();
  const { data: templates = [] } = useTemplates();
  // A lista vem sem as imagens (payload leve); o deck completo é buscado aqui.
  const { data: full, isFetching: loadingSlides } = useTemplate(template.id ? String(template.id) : undefined);
  const hydratedRef = useRef(false);

  useEffect(() => {
    if (!full || hydratedRef.current || slidesDirty) return;
    hydratedRef.current = true;
    setT((p) => ({ ...p, slides: full.slides }));
  }, [full, slidesDirty]);

  const save = async () => {
    if (busy) return;
    try {
      if (t.isDefault) {
        const sameType = templates.filter((x) => x.type === t.type && x.isDefault && x.id !== template.id);
        for (const st of sameType) {
          await updateTemplateMut.mutateAsync({ id: String(st.id!), patch: { isDefault: false } });
        }
      }

      // 1. Salva metadados do template
      const { slides: _unused, ...meta } = t;
      await updateTemplateMut.mutateAsync({ id: String(template.id!), patch: meta });

      // 2. Se os slides foram modificados, faz a compressão e envio fracionado em chunks de 3 slides
      if (slidesDirty) {
        setBusy({ done: 0, total: t.slides.length });

        // Sem slides restantes: envia um chunk vazio com isFirstChunk para limpar a
        // tabela (o for abaixo não executa com total === 0, então o DELETE nunca rodaria).
        if (t.slides.length === 0) {
          await saveSlidesChunkMut.mutateAsync({ templateId: String(template.id!), slides: [], isFirstChunk: true });
        } else {
          const compressedSlides = await Promise.all(
            t.slides.map(async (s, idx) => {
              if (!s.imageDataUrl) return s;
              const compressed = await compressImageDataUrl(s.imageDataUrl, 1024, 0.65);
              setBusy({ done: idx + 1, total: t.slides.length });
              return { ...s, imageDataUrl: compressed };
            })
          );

          const CHUNK_SIZE = 1;
          const total = compressedSlides.length;
          let chunkIndex = 0;

          for (let i = 0; i < total; i += CHUNK_SIZE) {
            const chunk = compressedSlides.slice(i, i + CHUNK_SIZE);
            setBusy({ done: Math.min(i + CHUNK_SIZE, total), total });
            await saveSlidesChunkMut.mutateAsync({
              templateId: String(template.id!),
              slides: chunk,
              isFirstChunk: chunkIndex === 0,
            });
            chunkIndex++;
          }
        }
      }

      notify({ title: "Template salvo", tone: "success" });
      onClose();
    } catch (e: any) {
      notify({ title: "Erro ao salvar template", description: e?.message ?? "Tente novamente.", tone: "danger" });
    } finally {
      setBusy(null);
    }
  };

  const reindexSlides = (slides: typeof t.slides) => {
    return slides.map((s, idx) => ({ ...s, index: idx + 1 }));
  };

  const addSlide = () => {
    setSlidesDirty(true);
    setT((p) => {
      const next = [...p.slides, { id: crypto.randomUUID(), title: "Novo slide", body: "", index: p.slides.length + 1 }];
      return { ...p, slides: reindexSlides(next) };
    });
  };

  const removeSlide = async (slideId: string, slideIndex: number) => {
    const slide = t.slides.find((x) => x.id === slideId);
    if (slide?.imageDataUrl || slide?.title || slide?.body) {
      const ok = await confirm({
        title: `Excluir o slide ${slideIndex + 1}?`,
        description: "Esta ação removerá o slide desta apresentação.",
        confirmLabel: "Excluir slide",
        tone: "danger",
      });
      if (!ok) return;
    }
    setSlidesDirty(true);
    const remaining = t.slides.filter((x) => x.id !== slideId);
    const nextSlides = reindexSlides(remaining);
    setT((p) => ({
      ...p,
      slides: nextSlides,
      questionInsertAfterSlide: Math.min(p.questionInsertAfterSlide, nextSlides.length),
    }));
  };

  const onFile = async (file?: File | null) => {
    if (!file) return;
    setErr(null);
    setBusy({ done: 0, total: 0 });
    try {
      const { parsePresentationFile } = await import("@/lib/parsers/pptx");
      const slides = await parsePresentationFile(file, (done, total) => setBusy({ done, total }));
      if (!slides.length) throw new Error("Nenhum slide encontrado no arquivo.");

      // Comprime as imagens geradas na importação
      const compressedSlides = await Promise.all(
        slides.map(async (s) => {
          if (!s.imageDataUrl) return s;
          const compressed = await compressImageDataUrl(s.imageDataUrl, 1280, 0.75);
          return { ...s, imageDataUrl: compressed };
        })
      );

      setSlidesDirty(true);
      const baseName = file.name.replace(/\.[^.]+$/, "").trim();
      const reindexed = reindexSlides(compressedSlides);

      setT((p) => ({
        ...p,
        slides: reindexed,
        sourceFileName: file.name,
        name: !p.name.trim() || /^Novo Template (RN1|RN2)$/.test(p.name.trim()) ? baseName || p.name : p.name,
        questionInsertAfterSlide: Math.min(p.questionInsertAfterSlide, reindexed.length),
      }));

    } catch (e: any) {
      setErr(e?.message ?? "Não foi possível processar o arquivo.");
    } finally {
      setBusy(null);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const confirmClose = async () => {
    if (slidesDirty || t.name !== template.name || t.type !== template.type || t.isDefault !== template.isDefault) {
      const ok = await confirm({
        title: "Descartar alterações no template?",
        description: "Você possui edições de slides ou arquivos importados não salvos. Se fechar agora, as alterações serão perdidas.",
        confirmLabel: "Descartar alterações",
        tone: "danger",
      });
      if (!ok) return;
    }
    onClose();
  };

  useEffect(() => {
    if (!autoImport) return;
    const id = window.setTimeout(() => fileRef.current?.click(), 250);
    return () => window.clearTimeout(id);
  }, [autoImport]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !busy) void confirmClose();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [slidesDirty, t, template, busy]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-[90] grid min-h-dvh place-items-center overflow-y-auto bg-[color:var(--modal-backdrop)] p-3 backdrop-blur-sm sm:p-4 animate-tab-in" onClick={() => void confirmClose()}>
      <div className="glass-card animate-scale-in max-h-[calc(100dvh-2rem)] w-full max-w-3xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-[color:var(--border-card)] px-5 py-3">
          <h3 className="font-display font-semibold">Editar Template</h3>
          <button className="btn-gold text-xs disabled:opacity-40" onClick={save} disabled={!!busy}><Check className="mr-1 inline size-4" /> Salvar</button>
        </div>
        <div className="max-h-[calc(100dvh-8rem)] overflow-y-auto p-5">
          <div className="grid gap-3 md:grid-cols-4">
            <div className="md:col-span-2">
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[color:var(--slate-light)]">Nome</label>
              <input className="input-field" value={t.name} onChange={(e) => setT({ ...t, name: e.target.value })} />
              <p className="mt-1 truncate text-[10px] text-[color:var(--slate-light)]">
                {t.sourceFileName ? `Arquivo original: ${t.sourceFileName}` : "Nenhum arquivo importado ainda."}
              </p>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[color:var(--slate-light)]">Tipo</label>
              <select className="input-field" value={t.type} onChange={(e) => setT({ ...t, type: e.target.value as "RN1" | "RN2" })}>
                <option value="RN1">RN1 — Diagnóstico</option>
                <option value="RN2">RN2 — Proposta</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[color:var(--slate-light)]">Perguntas após slide #</label>
              <select className="input-field" value={t.questionInsertAfterSlide} onChange={(e) => setT({ ...t, questionInsertAfterSlide: Number(e.target.value) })}>
                <option value={0}>0 — Antes do primeiro slide</option>
                {t.slides.map((_, i) => (
                  <option key={i + 1} value={i + 1}>
                    {i + 1} — Após o slide {i + 1}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-[10px] text-[color:var(--slate-light)]">Escolha a posição para as perguntas de nicho.</p>
            </div>
          </div>

          <label className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-lg border border-[color:var(--border-card)] p-3">
            <input
              type="checkbox"
              className="mt-0.5 size-4 accent-[color:var(--gold-accent)]"
              checked={!!t.isDefault}
              onChange={(e) => setT({ ...t, isDefault: e.target.checked })}
            />
            <span className="min-w-0">
              <span className="flex items-center gap-1.5 text-sm font-semibold"><Star className="size-3.5 text-[color:var(--gold-accent)]" /> Template padrão de {t.type}</span>
              <span className="mt-0.5 block text-[11px] text-[color:var(--slate-light)]">Vem pré-selecionado no Modo Palco para esta reunião. Só um template pode ser padrão por tipo.</span>
            </span>
          </label>



          <div className="mt-5 rounded-lg border border-dashed border-[color:var(--border-card)] p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="flex items-center gap-1.5 text-sm font-semibold"><FileUp className="size-4 text-[color:var(--gold-accent)]" /> Importar apresentação</p>
                <p className="mt-0.5 text-xs text-[color:var(--slate-light)]">PDF ou PPTX convertidos em slides HD (1280px) direto no navegador — nada é enviado a servidores.</p>
              </div>
              <button className="btn-ghost text-xs disabled:opacity-40" disabled={!!busy} onClick={() => fileRef.current?.click()}>
                {busy ? "Processando…" : "Escolher arquivo"}
              </button>
              <input ref={fileRef} type="file" accept=".pdf,.pptx,.ppt" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
            </div>
            {busy && (
              <div className="mt-3">
                <div className="h-1.5 overflow-hidden rounded-full bg-[color:var(--surface-raised)]">
                  <div className="h-full bg-[color:var(--gold-accent)] transition-all" style={{ width: `${busy.total ? (busy.done / busy.total) * 100 : 8}%` }} />
                </div>
                <p className="mt-1 text-[11px] text-[color:var(--slate-light)]">{busy.total ? `Renderizando slide ${busy.done} de ${busy.total}…` : "Lendo arquivo…"}</p>
              </div>
            )}
            {err && (
              <p className="mt-3 flex items-center gap-1.5 rounded-md border border-[color:var(--danger)]/40 bg-[color:var(--danger)]/10 p-2 text-xs text-[color:var(--danger)]">
                <AlertCircle className="size-3.5 shrink-0" /> {err}
              </p>
            )}
          </div>

          <div className="mt-5 mb-2 flex items-center justify-between">
            <h4 className="font-display text-sm font-semibold uppercase tracking-widest text-[color:var(--slate-light)]">
              Slides ({t.slides.length}){loadingSlides && !hydratedRef.current ? " · carregando…" : ""}
            </h4>
            <button className="btn-ghost inline-flex items-center gap-1.5 text-xs" onClick={addSlide}><Plus className="size-3.5" /> Slide</button>
          </div>
          <div className="space-y-2">
            {t.slides.map((s, i) => (
              <div key={s.id} className="rounded-md border border-[color:var(--border-card)] bg-[color:var(--navy-deep)] p-3">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[color:var(--gold-accent)]">Slide {i + 1}{i + 1 === t.questionInsertAfterSlide ? " · perguntas do nicho entram aqui" : ""}</span>
                  <button className="text-[color:var(--slate-light)] hover:text-[color:var(--danger)]" onClick={() => removeSlide(s.id, i)} aria-label={`Excluir slide ${i + 1}`}><Trash2 className="size-4" /></button>
                </div>
                {s.imageDataUrl ? (
                  <img src={s.imageDataUrl} alt={`Pré-visualização do slide ${i + 1}`} loading="lazy" className="w-full rounded border border-[color:var(--border-card)]" />
                ) : loadingSlides && !hydratedRef.current ? (
                  <div className="h-24 animate-pulse rounded border border-[color:var(--border-card)] bg-[color:var(--surface-raised)]" />
                ) : (
                  <>
                    <input className="input-field mb-2" placeholder="Título" value={s.title} onChange={(e) => { setSlidesDirty(true); const sl = [...t.slides]; sl[i] = { ...s, title: e.target.value }; setT({ ...t, slides: sl }); }} />
                    <textarea rows={3} className="input-field" placeholder="Conteúdo" value={s.body} onChange={(e) => { setSlidesDirty(true); const sl = [...t.slides]; sl[i] = { ...s, body: e.target.value }; setT({ ...t, slides: sl }); }} />
                  </>
                )}
              </div>
            ))}
            {t.slides.length === 0 && !loadingSlides && <p className="rounded-md border border-dashed border-[color:var(--border-card)] p-6 text-center text-sm text-[color:var(--slate-light)]">Nenhum slide — importe um PDF/PPTX ou crie manualmente.</p>}

          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
