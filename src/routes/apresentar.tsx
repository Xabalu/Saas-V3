import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useMemo, useState } from "react";
import { Search, Play, ArrowLeft, ShieldCheck, MonitorPlay, Users, BookOpen, Check } from "lucide-react";
import { db } from "@/lib/db";
import { usePrivacyStore } from "@/lib/stores/privacy-store";

export const Route = createFileRoute("/apresentar")({
  head: () => ({
    meta: [
      { title: "Modo Palco — SaaS Método V3" },
      { name: "description", content: "Selecione a reunião e o cliente do Kanban para iniciar a apresentação ao vivo sem expor dados internos." },
      { property: "og:title", content: "Modo Palco — Apresentação segura" },
      { property: "og:description", content: "Apresente reuniões sem expor valores ou outros clientes." },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: StagePage,
});

type MeetingKey = "RN1" | "RN2";

const MEETINGS: Record<MeetingKey, { stage: string; label: string; sub: string }> = {
  RN1: { stage: "diagnostico", label: "Reunião 1 — Diagnóstico", sub: "REU. DIAGNÓSTICO" },
  RN2: { stage: "proposta", label: "Reunião 2 — Proposta", sub: "REU. PROPOSTA" },
};

function StagePage() {
  const navigate = useNavigate();
  const clients = useLiveQuery(() => db.clients.toArray(), []) ?? [];
  const templates = useLiveQuery(() => db.templates.toArray(), []) ?? [];
  const niches = useLiveQuery(() => db.niches.toArray(), []) ?? [];
  const setPrivacy = usePrivacyStore((s) => s.setPrivacy);

  const [meeting, setMeeting] = useState<MeetingKey>("RN1");
  const [q, setQ] = useState("");
  const [clientId, setClientId] = useState<number | null>(null);
  const [templateId, setTemplateId] = useState<number | null>(null);

  const stageClients = useMemo(
    () => clients.filter((c) => c.stage === MEETINGS[meeting].stage),
    [clients, meeting]
  );

  const filtered = useMemo(
    () => stageClients.filter((c) => !q || `${c.name} ${c.company ?? ""}`.toLowerCase().includes(q.toLowerCase())),
    [stageClients, q]
  );

  const meetingTemplates = useMemo(
    () => templates.filter((t) => t.type === meeting),
    [templates, meeting]
  );

  // Reset seleções ao trocar de reunião e pré-selecionar o template padrão.
  useEffect(() => {
    setClientId(null);
    setQ("");
  }, [meeting]);

  useEffect(() => {
    setTemplateId((prev) =>
      prev != null && meetingTemplates.some((t) => t.id === prev)
        ? prev
        : (meetingTemplates[0]?.id ?? null)
    );
  }, [meetingTemplates]);

  const selectedClient = clients.find((c) => c.id === clientId) ?? null;
  const nicheId = selectedClient?.nicheId ?? null;
  const nicheName = niches.find((n) => n.id === nicheId)?.name ?? null;

  const ready = clientId != null && templateId != null;

  const start = () => {
    if (!ready) return;
    setPrivacy(true);
    navigate({
      to: "/apresentacao/$id",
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
            Escolha a reunião: a lista mostra apenas os clientes que estão na coluna correspondente do Kanban. Nada do CRM é carregado depois que a apresentação começa.
          </p>
        </div>

        <div className="mt-8 grid gap-5 lg:grid-cols-[1.15fr_1fr]">
          <section className="glass-card p-5">
            <StepTitle n={1} icon={Users} label="Reunião e cliente" />

            <div role="tablist" aria-label="Tipo de reunião" className="mt-4 grid grid-cols-2 gap-2">
              {(Object.keys(MEETINGS) as MeetingKey[]).map((k) => {
                const count = clients.filter((c) => c.stage === MEETINGS[k].stage).length;
                const active = meeting === k;
                return (
                  <button
                    key={k}
                    role="tab"
                    aria-selected={active}
                    onClick={() => setMeeting(k)}
                    className={`tap rounded-xl border px-3 py-2.5 text-left transition ${
                      active
                        ? "border-[color:var(--gold-accent)] bg-[color:var(--gold-accent)]/10"
                        : "border-[color:var(--border-card)] hover:border-[color:var(--border-glass)]"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] font-bold uppercase tracking-widest text-[color:var(--gold-accent)]">{k}</span>
                      <span className="rounded-full bg-[color:var(--surface-raised)] px-2 py-0.5 text-[10px] text-[color:var(--slate-light)]">{count}</span>
                    </div>
                    <div className="mt-1 text-sm font-medium leading-tight">{MEETINGS[k].label}</div>
                    <div className="text-[11px] text-[color:var(--slate-light)]">Kanban: {MEETINGS[k].sub}</div>
                  </button>
                );
              })}
            </div>

            <div className="relative mt-4">
              <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[color:var(--slate-light)]" />
              <input className="input-field !pl-9" placeholder="Buscar cliente ou empresa..." value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar cliente" />
            </div>
            <ul role="list" className="mt-3 max-h-[300px] space-y-1.5 overflow-y-auto pr-1">
              {filtered.map((c) => (
                <li key={c.id}>
                  <button
                    onClick={() => setClientId(c.id!)}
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
                      <span className="block truncate text-[11px] text-[color:var(--slate-light)]">
                        {c.company ?? "Sem empresa"}
                        {c.nicheId ? ` · ${niches.find((n) => n.id === c.nicheId)?.name ?? "Nicho"}` : ""}
                      </span>
                    </span>
                    {clientId === c.id && <Check className="size-4 text-[color:var(--gold-accent)]" />}
                  </button>
                </li>
              ))}
              {filtered.length === 0 && (
                <li className="rounded-xl border border-dashed border-[color:var(--border-card)] p-6 text-center text-xs text-[color:var(--slate-light)]">
                  Nenhum cliente em <strong>{MEETINGS[meeting].sub}</strong>. Mova o card no pipeline para essa coluna.
                </li>
              )}
            </ul>
          </section>

          <div className="space-y-5">
            <section className="glass-card p-5">
              <StepTitle n={2} icon={MonitorPlay} label={`Template ${meeting}`} />
              <div className="mt-4 grid gap-2 sm:grid-cols-2">
                {meetingTemplates.map((t) => (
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
                {meetingTemplates.length === 0 && (
                  <p className="col-span-full text-xs text-[color:var(--slate-light)]">Nenhum template {meeting} criado ainda.</p>
                )}
              </div>
            </section>

            <section className="glass-card p-5">
              <StepTitle n={3} icon={BookOpen} label="Nicho (da ficha do cliente)" />
              <p className="mt-3 text-sm">
                {selectedClient
                  ? nicheName
                    ? <>Perguntas de <strong className="text-[color:var(--gold-accent)]">{nicheName}</strong> serão injetadas automaticamente.</>
                    : <span className="text-[color:var(--slate-light)]">Este cliente não tem nicho na ficha — a apresentação segue sem perguntas de nicho.</span>
                  : <span className="text-[color:var(--slate-light)]">Selecione um cliente para herdar o nicho cadastrado na ficha.</span>}
              </p>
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
