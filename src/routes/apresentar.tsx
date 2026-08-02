import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { useMemo, useState } from "react";
import { Search, Play, ArrowLeft, ShieldCheck, MonitorPlay, Users, BookOpen, Check } from "lucide-react";
import { db } from "@/lib/db";
import { usePrivacyStore } from "@/lib/stores/privacy-store";

export const Route = createFileRoute("/apresentar")({
  head: () => ({
    meta: [
      { title: "Modo Palco — SaaS Método V3" },
      { name: "description", content: "Selecione o cliente, o template e o nicho para iniciar a apresentação ao vivo sem expor dados internos." },
      { property: "og:title", content: "Modo Palco — Apresentação segura" },
      { property: "og:description", content: "Apresente reuniões sem expor valores ou outros clientes." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: StagePage,
});

function StagePage() {
  const navigate = useNavigate();
  const clients = useLiveQuery(() => db.clients.toArray(), []) ?? [];
  const templates = useLiveQuery(() => db.templates.toArray(), []) ?? [];
  const niches = useLiveQuery(() => db.niches.toArray(), []) ?? [];
  const setPrivacy = usePrivacyStore((s) => s.setPrivacy);

  const [q, setQ] = useState("");
  const [clientId, setClientId] = useState<number | null>(null);
  const [templateId, setTemplateId] = useState<number | null>(null);
  const [nicheId, setNicheId] = useState<number | null>(null);

  const filtered = useMemo(
    () => clients.filter((c) => !q || `${c.name} ${c.company ?? ""}`.toLowerCase().includes(q.toLowerCase())),
    [clients, q]
  );

  const selectClient = (id: number) => {
    setClientId(id);
    const c = clients.find((x) => x.id === id);
    if (c?.nicheId) setNicheId(c.nicheId);
  };

  const ready = clientId != null && templateId != null;

  const start = () => {
    if (!ready) return;
    setPrivacy(true);
    navigate({
      to: "/templates/$id/apresentar",
      params: { id: String(templateId) },
      search: { clientId: clientId ?? undefined, nicheId: nicheId ?? undefined },
    });
  };

  return (
    <div className="min-h-screen app-canvas">
      <header className="sticky top-0 z-20 flex items-center gap-3 border-b border-[color:var(--border-card)] bg-[color:var(--bg-app)]/75 px-4 py-3 backdrop-blur-xl md:px-8">
        <Link to="/dashboard" className="tap inline-flex items-center gap-2 rounded-lg border border-[color:var(--border-card)] px-3 py-1.5 text-xs text-[color:var(--slate-light)] hover:text-[color:var(--text-main)]">
          <ArrowLeft className="size-3.5" /> Sair do Modo Palco
        </Link>
        <div className="ml-auto inline-flex items-center gap-1.5 rounded-lg border border-[color:var(--border-glass)] bg-[color:var(--gold-accent)]/10 px-3 py-1.5 text-[10px] font-bold uppercase tracking-[0.2em] text-[color:var(--gold-accent)]">
          <ShieldCheck className="size-3.5" /> Ambiente isolado
        </div>
      </header>

      <main className="mx-auto max-w-[1200px] p-4 md:p-8">
        <div className="animate-tab-in">
          <h1 className="font-display text-2xl uppercase leading-none md:text-4xl">Modo Palco</h1>
          <p className="mt-3 max-w-2xl text-sm text-[color:var(--slate-light)]">
            Esta tela é a única porta de entrada da apresentação. Nada do CRM — valores, pipeline ou outros clientes — é carregado depois que a reunião começa.
          </p>
        </div>

        <div className="mt-8 grid gap-5 lg:grid-cols-[1.15fr_1fr]">
          <section className="glass-card p-5">
            <StepTitle n={1} icon={Users} label="Cliente da reunião" />
            <div className="relative mt-4">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[color:var(--slate-light)]" />
              <input className="input-field !pl-9" placeholder="Buscar cliente ou empresa..." value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar cliente" />
            </div>
            <ul role="list" className="mt-3 max-h-[340px] space-y-1.5 overflow-y-auto pr-1">
              {filtered.map((c) => (
                <li key={c.id}>
                  <button
                    onClick={() => selectClient(c.id!)}
                    aria-pressed={clientId === c.id}
                    className={`tap flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition ${
                      clientId === c.id
                        ? "border-[color:var(--gold-accent)] bg-[color:var(--gold-accent)]/10"
                        : "border-[color:var(--border-card)] hover:border-[color:var(--border-glass)]"
                    }`}
                  >
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-[color:var(--surface-raised)] font-display text-[11px] text-[color:var(--gold-accent)]">
                      {c.name.slice(0, 2).toUpperCase()}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium">{c.name}</span>
                      <span className="block truncate text-[11px] text-[color:var(--slate-light)]">{c.company ?? "Sem empresa"}</span>
                    </span>
                    {clientId === c.id && <Check className="size-4 text-[color:var(--gold-accent)]" />}
                  </button>
                </li>
              ))}
              {filtered.length === 0 && (
                <li className="rounded-xl border border-dashed border-[color:var(--border-card)] p-6 text-center text-xs text-[color:var(--slate-light)]">
                  Nenhum cliente encontrado. Cadastre no pipeline primeiro.
                </li>
              )}
            </ul>
          </section>

          <div className="space-y-5">
            <section className="glass-card p-5">
              <StepTitle n={2} icon={MonitorPlay} label="Template da reunião" />
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                {templates.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => setTemplateId(t.id!)}
                    aria-pressed={templateId === t.id}
                    className={`tap rounded-xl border p-3 text-left transition ${
                      templateId === t.id
                        ? "border-[color:var(--gold-accent)] bg-[color:var(--gold-accent)]/10"
                        : "border-[color:var(--border-card)] hover:border-[color:var(--border-glass)]"
                    }`}
                  >
                    <div className="text-[10px] font-bold uppercase tracking-widest text-[color:var(--gold-accent)]">{t.type}</div>
                    <div className="mt-1 text-sm font-medium leading-tight">{t.name}</div>
                    <div className="mt-1 text-[11px] text-[color:var(--slate-light)]">{t.slides.length} slides</div>
                  </button>
                ))}
                {templates.length === 0 && (
                  <p className="col-span-full text-xs text-[color:var(--slate-light)]">Nenhum template criado ainda.</p>
                )}
              </div>
            </section>

            <section className="glass-card p-5">
              <StepTitle n={3} icon={BookOpen} label="Nicho (perguntas injetadas)" />
              <select
                className="input-field mt-4"
                value={nicheId ?? ""}
                onChange={(e) => setNicheId(e.target.value ? Number(e.target.value) : null)}
                aria-label="Nicho da apresentação"
              >
                <option value="">Sem perguntas de nicho</option>
                {niches.map((n) => (
                  <option key={n.id} value={n.id}>{n.name}</option>
                ))}
              </select>
            </section>

            <button onClick={start} disabled={!ready} className="btn-gold flex w-full items-center justify-center gap-2 py-3 disabled:cursor-not-allowed disabled:opacity-40">
              <Play className="size-4" /> Iniciar apresentação
            </button>
            <p className="text-center text-[11px] text-[color:var(--slate-light)]">
              O Modo Cliente é ativado automaticamente ao iniciar e permanece ligado ao encerrar.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}

function StepTitle({ n, icon: Icon, label }: { n: number; icon: any; label: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="grid size-6 place-items-center rounded-md bg-[color:var(--gold-accent)]/15 font-display text-[11px] text-[color:var(--gold-accent)]">{n}</span>
      <Icon className="size-4 text-[color:var(--slate-light)]" aria-hidden="true" />
      <h2 className="font-display text-sm uppercase tracking-wide">{label}</h2>
    </div>
  );
}
