import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import {
  ArrowLeft,
  Check,
  Loader2,
  Plus,
  Sparkles,
  X,
} from "lucide-react";
import { createPortal } from "react-dom";
import { RadarChart, Radar, PolarGrid, PolarAngleAxis, PolarRadiusAxis, ResponsiveContainer } from "recharts";

import {
  type Client,
  type PlatformKey,
  type PlatformExists,
  type PlatformData,
  type QuestionAnswer,
  type ClassificationData,
} from "@/lib/db";
import {
  useNiches,
  useCreateClient,
  useCreateNiche,
  useSaveClassification,
  useRunClassificationAi,
  useRunClassificationAudit,
  useFetchWebEvidence,
  useAiSettings,
} from "@/hooks/use-turso";
import { useDialogs } from "@/components/app-dialogs";
import { useOperatorStore } from "@/lib/stores/operator-store";
import { slugify } from "@/lib/niche-markdown";
import {
  PLATFORM_KEYS,
  PLATFORM_LABELS,
  PLATFORM_QUESTIONS,
  calcPlatformScore,
  calcGlobalScore,
  createInitialClassificationData,
  recomputeScores,
  normalizeAiResult,
  normalizeCompetitor,
  formatClassificationDate,
  type RawAiResult,
  type RawCompetitor,
  type RunClassificationAuditInput,
} from "@/lib/classification";
import { formatContent } from "@/lib/classification-markdown";
import { maskCpfCnpj, maskWhatsapp } from "@/lib/utils/mask";
import { UF_OPTIONS, citiesForUf } from "@/lib/utils/locations";

export const Route = createFileRoute("/classificacao")({
  head: () => ({
    meta: [
      { title: "Análise e Classificação de Cliente — SaaS Método V3" },
      { name: "description", content: "Auditoria de presença digital em 7 plataformas, comparativo e recomendação." },
    ],
  }),
  component: ClassificationPage,
});

/* ========================================================================== */
/* Tipos e constantes locais                                                   */
/* ========================================================================== */

type Target = { id: string; label: string; data: ClassificationData };
const TARGET_COLORS = ["var(--gold-accent)", "#8b5cf6", "#22d3ee", "#fb923c"];

const PLATFORM_ORDER: PlatformKey[] = PLATFORM_KEYS;

const EXISTS_OPTIONS: { value: PlatformExists; label: string }[] = [
  { value: "true", label: "Sim" },
  { value: "false", label: "Não" },
];

/* ========================================================================== */
/* Componente principal                                                        */
/* ========================================================================== */

function ClassificationPage() {
  const { data: niches = [] } = useNiches();
  const createNicheMut = useCreateNiche();
  const createClientMut = useCreateClient();
  const saveClassificationMut = useSaveClassification();
  const runAiMut = useRunClassificationAi();
  const aiSettings = useAiSettings();
  const { notify } = useDialogs();
  const operator = useOperatorStore((s) => s.operator);

  // Encaminhar para /progresso (botão Voltar) — só client-side, sem Link.
  const goBack = () => window.history.back();

  const [targets, setTargets] = useState<Target[]>([
    { id: "t0", label: "Cliente Principal", data: createInitialClassificationData() },
  ]);
  const [activeIndex, setActiveIndex] = useState(0);
  const [platformTab, setPlatformTab] = useState<PlatformKey>("gmn");
  const [tab, setTab] = useState<"plataformas" | "ia" | "resultados">("plataformas");
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [successOpen, setSuccessOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  /** Banner mostrando que a IA já preencheu dados (apenas no target ativo). */
  const [aiApplied, setAiApplied] = useState<Record<string, boolean>>({});

  const active = targets[activeIndex];

  const updateActive = (patch: Partial<ClassificationData> | ((d: ClassificationData) => ClassificationData)) => {
    setTargets((prev) =>
      prev.map((t, i) =>
        i === activeIndex ? { ...t, data: typeof patch === "function" ? patch(t.data) : { ...t.data, ...patch } } : t
      )
    );
  };

  const setExists = (k: PlatformKey, v: PlatformExists) => {
    updateActive((d) => ({
      ...d,
      platforms: { ...d.platforms, [k]: { ...d.platforms[k], exists: v } },
    }));
  };

  const setAnswer = (k: PlatformKey, qid: string, score: QuestionAnswer["score"]) => {
    updateActive((d) => ({
      ...d,
      platforms: {
        ...d.platforms,
        [k]: { ...d.platforms[k], answers: { ...d.platforms[k].answers, [qid]: { score } } },
      },
    }));
  };

  const addCompetitor = () => {
    if (targets.length >= 4) {
      notify({ title: "Limite de concorrentes", description: "O comparativo suporta até 3 concorrentes.", tone: "info" });
      return;
    }
    setTargets((prev) => [
      ...prev,
      { id: `t${prev.length}`, label: `Concorrente ${prev.length}`, data: createInitialClassificationData() },
    ]);
  };

  const removeCompetitor = (idx: number) => {
    if (idx === 0) return;
    setTargets((prev) => prev.filter((_, i) => i !== idx));
    setActiveIndex((prevIdx) => (prevIdx >= idx ? Math.max(0, prevIdx - 1) : prevIdx));
  };

  const onApplyStage1 = (raw: RawAiResult) => {
    // ETAPA 1 — aplica clientInfo + plataformas + concorrentes (sem aiAudit).
    setTargets((prev) =>
      prev.map((t, i) => (i === 0 ? { ...t, data: normalizeAiResult(t.data, raw) } : t)),
    );

    // Aplica os concorrentes (até 3) em t1/t2/t3 — somente nas posições que
    // ainda NÃO foram tocadas pelo usuário (preserva o que ele preencheu).
    const comps = (raw.competitors ?? []).filter(Boolean).slice(0, 3) as RawCompetitor[];
    setTargets((prev) => {
      let next = prev.slice();
      for (let idx = 0; idx < comps.length; idx++) {
        const compData = normalizeCompetitor(comps[idx]);
        const slot = idx + 1;
        const existing = next[slot];
        const userTouched =
          existing &&
          (existing.data.clientInfo.establishmentName?.trim() ||
            Object.values(existing.data.platforms).some(
              (p) => p?.exists !== "" || Object.values(p?.answers ?? {}).some((a) => (a?.score ?? 0) > 0),
            ));
        if (existing && userTouched) {
          // preserva: só preenche o nome se estiver vazio
          if (!existing.data.clientInfo.establishmentName?.trim()) {
            next[slot] = { ...existing, data: { ...existing.data, clientInfo: { ...existing.data.clientInfo, establishmentName: compData.clientInfo.establishmentName } } };
          }
          continue;
        }
        const newTarget: Target = {
          id: `t${slot}`,
          label: `Concorrente ${slot}`,
          data: compData,
        };
        if (next[slot]) next[slot] = newTarget;
        else next.push(newTarget);
      }
      return next;
    });

    const appliedMap: Record<string, boolean> = { t0: true };
    for (let idx = 0; idx < comps.length; idx++) appliedMap[`t${idx + 1}`] = true;
    setAiApplied((prev) => ({ ...prev, ...appliedMap }));
    setTab("resultados");
    notify({
      title: "Análise da IA aplicada",
      description:
        comps.length > 0
          ? `Cliente + ${comps.length} concorrente(s) preenchidos.`
          : "Cliente principal preenchido (sem concorrentes próximos).",
      tone: "success",
    });
  };

  // ETAPA 2 — aplica só o markdown da auditoria no alvo ATIVO.
  const onApplyStage2 = (content: string) => {
    const nowIso = new Date().toISOString();
    setTargets((prev) =>
      prev.map((t, i) =>
        i === activeIndex
          ? { ...t, data: { ...t.data, aiAudit: { content, date: nowIso } } }
          : t,
      ),
    );
  };

  const save = async () => {
    if (saving) return; // B7 guard
    const main = targets[0];
    if (!main) return;
    const name = (main.data.clientInfo.establishmentName || "").trim();
    if (!name) {
      setErrors({ establishmentName: "Nome do estabelecimento é obrigatório." });
      notify({ title: "Campos obrigatórios", description: "Preencha o nome do estabelecimento.", tone: "danger" });
      return;
    }
    setErrors({});

    setSaving(true);
    const now = Date.now();
    const d = recomputeScores(main.data);

    // B6: nicho vindo da IA que não está na lista → cria via useCreateNiche.
    let nicheId = d.clientInfo.nicheId;
    if (!nicheId && d.clientInfo.niche?.trim()) {
      const found = niches.find(
        (n) => n.name.trim().toLowerCase() === d.clientInfo.niche!.trim().toLowerCase()
      );
      if (found) nicheId = String(found.id);
      else if (!createNicheMut.isPending) {
        try {
          const newNicheId = await createNicheMut.mutateAsync({
            name: d.clientInfo.niche.trim(),
            slug: slugify(d.clientInfo.niche),
            questions: [],
            createdAt: now,
          });
          nicheId = newNicheId;
        } catch (err) {
          console.error("Erro ao criar nicho:", err);
        }
      }
    }

    const client: Omit<Client, "id"> = {
      name,
      company: d.clientInfo.company?.trim() || undefined,
      whatsapp: d.clientInfo.whatsapp || d.clientInfo.telefone || undefined,
      email: d.clientInfo.email?.trim() || undefined,
      cpfCnpj: d.clientInfo.cnpj || undefined,
      city: d.clientInfo.city?.trim() || undefined,
      uf: d.clientInfo.uf?.trim().toUpperCase() || undefined,
      nicheId,
      responsible: operator,
      stage: "lead", // coluna QUALIFICAÇÃO
      order: now,
      history: [
        {
          at: now,
          operator,
          action: `Análise e classificação criada (score global ${d.scores.total}%)`,
        },
      ],
      createdAt: now,
      updatedAt: now,
    };

    try {
      const clientId = await createClientMut.mutateAsync(client);
      await saveClassificationMut.mutateAsync({ clientId, data: d });
      notify({
        title: "Análise salva",
        description: `Lead "${client.name}" criado na coluna QUALIFICAÇÃO.`,
        tone: "success",
      });
      setSuccessOpen(true);
    } catch (err) {
      console.error(err);
      notify({ title: "Erro ao salvar", description: "Falha ao gravar o lead. Tente novamente.", tone: "danger" });
    } finally {
      setSaving(false);
    }
  };

  const global = useMemo(() => calcGlobalScore(active?.data.platforms ?? {}), [active]);
  const recommendations = useMemo(() => buildRecommendations(active?.data), [active]);

  return (
    <div className="mx-auto max-w-6xl p-4 md:p-6">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold md:text-3xl">Análise e Classificação de Cliente</h1>
          <p className="mt-1 text-sm text-[color:var(--slate-light)]">
            Audite a presença digital em 7 plataformas e crie um lead na coluna Qualificação.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button className="btn-ghost inline-flex items-center gap-2" onClick={goBack}>
            <ArrowLeft className="size-4" /> Voltar
          </button>
          <button
            className="btn-gold inline-flex items-center gap-2"
            onClick={() => {
              if (!aiSettings.data?.hasKey) {
                notify({
                  title: "Chave NVIDIA não configurada",
                  description: "Vá em Configurações → IA / Classificação para adicionar a chave.",
                  tone: "danger",
                });
                return;
              }
              setAiModalOpen(true);
            }}
          >
            <Sparkles className="size-4" /> Classificar com IA
          </button>
        </div>
      </header>

      {/* Alternar alvo */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        {targets.map((t, i) => (
          <button
            key={t.id}
            onClick={() => setActiveIndex(i)}
            aria-pressed={i === activeIndex}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
              i === activeIndex
                ? "border-[color:var(--gold-accent)] bg-[color:var(--gold-accent)]/10 text-[color:var(--gold-accent)]"
                : "border-[color:var(--border-card)] text-[color:var(--slate-light)] hover:border-[color:var(--border-glass)]"
            }`}
          >
            {t.label}
          </button>
        ))}
        <button
          className="btn-ghost inline-flex items-center gap-1.5 text-xs"
          onClick={addCompetitor}
        >
          <Plus className="size-3.5" /> Concorrente
        </button>
      </div>

      {/* Abas principais */}
      <div className="mb-4 flex flex-wrap gap-1 border-b border-[color:var(--border-card)]">
        {(
          [
            { key: "plataformas", label: "Plataformas" },
            { key: "ia", label: "Auditoria de IA" },
            { key: "resultados", label: "Resultados" },
          ] as const
        ).map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`-mb-px rounded-t-lg px-4 py-2 text-sm font-semibold transition ${
              tab === t.key
                ? "border border-b-0 border-[color:var(--border-card)] bg-[color:var(--surface-raised)] text-[color:var(--gold-accent)]"
                : "border border-transparent text-[color:var(--slate-light)] hover:text-[color:var(--gold-accent)]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "plataformas" && (
        <div className="grid gap-4 md:grid-cols-[220px_1fr]">
          {/* Coluna esquerda: cadastro */}
          <section className="glass-card h-fit p-4">
            <h3 className="mb-3 font-display text-[10px] font-bold uppercase tracking-[0.18em] text-[color:var(--gold-accent)]">
              Identificação
            </h3>
            <div className="space-y-2.5">
              <Field label="Nome do estabelecimento" required error={errors.establishmentName}>
                <input
                  className="input-field"
                  placeholder="Ex.: Dra. Ana Odontologia"
                  value={active?.data.clientInfo.establishmentName ?? ""}
                  onChange={(e) =>
                    updateActive((d) => ({
                      ...d,
                      clientInfo: { ...d.clientInfo, establishmentName: e.target.value },
                    }))
                  }
                />
              </Field>
              <Field label="Empresa">
                <input
                  className="input-field"
                  placeholder="Razão social"
                  value={active?.data.clientInfo.company ?? ""}
                  onChange={(e) =>
                    updateActive((d) => ({
                      ...d,
                      clientInfo: { ...d.clientInfo, company: e.target.value },
                    }))
                  }
                />
              </Field>
              <Field label="WhatsApp">
                <input
                  className="input-field"
                  placeholder="(11) 99999-9999"
                  inputMode="tel"
                  value={active?.data.clientInfo.whatsapp ?? ""}
                  onChange={(e) =>
                    updateActive((d) => ({
                      ...d,
                      clientInfo: { ...d.clientInfo, whatsapp: maskWhatsapp(e.target.value) },
                    }))
                  }
                />
              </Field>
              <Field label="E-mail">
                <input
                  className="input-field"
                  placeholder="contato@dominio.com"
                  inputMode="email"
                  value={active?.data.clientInfo.email ?? ""}
                  onChange={(e) =>
                    updateActive((d) => ({
                      ...d,
                      clientInfo: { ...d.clientInfo, email: e.target.value },
                    }))
                  }
                />
              </Field>
              <Field label="CPF / CNPJ">
                <input
                  className="input-field"
                  placeholder="00.000.000/0000-00"
                  inputMode="numeric"
                  value={active?.data.clientInfo.cnpj ?? ""}
                  onChange={(e) =>
                    updateActive((d) => ({
                      ...d,
                      clientInfo: { ...d.clientInfo, cnpj: maskCpfCnpj(e.target.value) },
                    }))
                  }
                />
              </Field>
              <div className="grid grid-cols-2 gap-2.5">
                <Field label="Cidade">
                  <input
                    className="input-field"
                    placeholder="Cidade"
                    value={active?.data.clientInfo.city ?? ""}
                    onChange={(e) =>
                      updateActive((d) => ({
                        ...d,
                        clientInfo: { ...d.clientInfo, city: e.target.value },
                      }))
                    }
                  />
                </Field>
                <Field label="UF">
                  <input
                    className="input-field"
                    maxLength={2}
                    placeholder="UF"
                    value={active?.data.clientInfo.uf ?? ""}
                    onChange={(e) =>
                      updateActive((d) => ({
                        ...d,
                        clientInfo: { ...d.clientInfo, uf: e.target.value.toUpperCase() },
                      }))
                    }
                  />
                </Field>
              </div>
              <Field label="Nicho">
                <select
                  className="input-field"
                  value={active?.data.clientInfo.nicheId ?? ""}
                  onChange={(e) =>
                    updateActive((d) => ({
                      ...d,
                      clientInfo: { ...d.clientInfo, nicheId: e.target.value || undefined },
                    }))
                  }
                >
                  <option value="">Selecione o nicho…</option>
                  {niches.map((n) => (
                    <option key={String(n.id)} value={String(n.id)}>
                      {n.name}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          </section>

          {/* Coluna direita: 7 abas de plataformas */}
          <div>
            <div className="mb-3 flex flex-wrap gap-1">
              {PLATFORM_ORDER.map((k) => (
                <button
                  key={k}
                  onClick={() => setPlatformTab(k)}
                  aria-pressed={platformTab === k}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                    platformTab === k
                      ? "border-[color:var(--gold-accent)] bg-[color:var(--gold-accent)]/10 text-[color:var(--gold-accent)]"
                      : "border-[color:var(--border-card)] text-[color:var(--slate-light)] hover:border-[color:var(--border-glass)]"
                  }`}
                >
                  {PLATFORM_LABELS[k]}
                </button>
              ))}
            </div>

            <section className="glass-card p-4">
              <h3 className="mb-3 font-display text-base font-bold">{PLATFORM_LABELS[platformTab]}</h3>
              <div className="mb-4">
                <div className="mb-1 text-[11px] font-semibold uppercase tracking-wider text-[color:var(--slate-light)]">
                  Possui presença?
                </div>
                <div className="flex flex-wrap gap-2">
                  {EXISTS_OPTIONS.map((o) => (
                    <button
                      key={o.value}
                      onClick={() => setExists(platformTab, o.value)}
                      aria-pressed={(active?.data.platforms[platformTab]?.exists ?? "") === o.value}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
                        (active?.data.platforms[platformTab]?.exists ?? "") === o.value
                          ? "border-[color:var(--gold-accent)] bg-[color:var(--gold-accent)]/10 text-[color:var(--gold-accent)]"
                          : "border-[color:var(--border-card)] text-[color:var(--slate-light)] hover:border-[color:var(--border-glass)]"
                      }`}
                    >
                      {o.label}
                    </button>
                  ))}
                  {(active?.data.platforms[platformTab]?.exists ?? "") === "" && (
                    <span className="self-center text-[10px] text-[color:var(--slate-light)]">
                      Selecione para responder as perguntas
                    </span>
                  )}
                </div>
              </div>
              {active?.data.platforms[platformTab]?.exists === "true" && (
                <div className="space-y-2">
                  {PLATFORM_QUESTIONS[platformTab].map((q) => {
                    const cur = active.data.platforms[platformTab].answers?.[q.id];
                    return (
                      <div key={q.id} className="flex items-start justify-between gap-3 rounded-lg border border-[color:var(--border-card)] p-2.5">
                        <div className="min-w-0 text-sm">{q.title}</div>
                        <div className="flex shrink-0 gap-1">
                          {(
                            [
                              { v: 3 as const, label: "Sim" },
                              { v: 2 as const, label: "Parcial" },
                              { v: 0 as const, label: "Não" },
                            ]
                          ).map((opt) => (
                            <button
                              key={opt.v}
                              onClick={() => setAnswer(platformTab, q.id, opt.v)}
                              aria-pressed={cur?.score === opt.v}
                              className={`rounded-md px-2 py-1 text-[10px] font-bold uppercase tracking-wide transition ${
                                cur?.score === opt.v
                                  ? "bg-[color:var(--gold-accent)] text-[color:var(--navy-deep)]"
                                  : "bg-[color:var(--surface-raised)] text-[color:var(--slate-light)] hover:text-[color:var(--gold-accent)]"
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {tab === "ia" && (
        <section className="glass-card p-4">
          <h3 className="mb-2 font-display text-base font-bold">Auditoria de IA</h3>
          {active?.data.aiAudit?.content ? (
            <>
              <p className="mb-3 text-[11px] text-[color:var(--slate-light)]">
                Auditoria gerada em {formatClassificationDate(active.data.aiAudit.date)}.
              </p>
              <div className="rounded-xl border border-[color:var(--border-card)] bg-[color:var(--surface-raised)] p-4">
                {formatContent(active.data.aiAudit.content)}
              </div>
            </>
          ) : (
            <div className="rounded-xl border border-dashed border-[color:var(--border-card)] p-6 text-center">
              <Sparkles className="mx-auto size-6 text-[color:var(--slate-light)]" />
              <p className="mt-2 text-sm text-[color:var(--slate-light)]">
                Nenhuma auditoria de IA para este {active.label.toLowerCase()}.
              </p>
              <button className="btn-gold mt-3 inline-flex items-center gap-2" onClick={() => setAiModalOpen(true)}>
                <Sparkles className="size-4" /> Classificar com IA
              </button>
            </div>
          )}
        </section>
      )}

      {tab === "resultados" && (
        <div className="grid gap-4 md:grid-cols-2">
          <section className="glass-card p-4">
            <h3 className="mb-3 font-display text-base font-bold">Pontuação</h3>
            <div className="mb-3 flex items-end gap-2">
              <span className="font-display text-4xl font-bold text-[color:var(--gold-accent)]">
                {global}%
              </span>
              <span className="mb-1 text-xs text-[color:var(--slate-light)]">score global</span>
            </div>
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart data={radarData(targets)} outerRadius="70%">
                  <PolarGrid />
                  <PolarAngleAxis dataKey="platform" tick={{ fill: "var(--slate-light)", fontSize: 10 }} />
                  <PolarRadiusAxis domain={[0, 100]} tick={false} axisLine={false} />
                  {targets.map((t, i) => (
                    <Radar
                      key={t.id}
                      name={t.label}
                      dataKey={t.id}
                      stroke={TARGET_COLORS[i % TARGET_COLORS.length]}
                      fill={TARGET_COLORS[i % TARGET_COLORS.length]}
                      fillOpacity={0.15}
                      strokeWidth={1.5}
                    />
                  ))}
                </RadarChart>
              </ResponsiveContainer>
            </div>
          </section>

          <section className="glass-card p-4">
            <h3 className="mb-3 font-display text-base font-bold">Recomendações</h3>
            {recommendations.length === 0 ? (
              <p className="text-xs text-[color:var(--slate-light)]">
                Nenhuma recomendação crítica. Marque as plataformas com presença para ver sugestões de melhoria.
              </p>
            ) : (
              <ul className="space-y-2">
                {recommendations.map((r) => (
                  <li key={r.platform} className="rounded-lg border border-[color:var(--border-card)] p-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold">{r.title}</span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          r.severity === "Alta"
                            ? "bg-[color:var(--danger)]/15 text-[color:var(--danger)]"
                            : "bg-[color:var(--info)]/15 text-[color:var(--info)]"
                        }`}
                      >
                        {r.severity}
                      </span>
                    </div>
                    <p className="mt-1 text-xs leading-snug text-[color:var(--slate-light)]">{r.desc}</p>
                    <div className="mt-1.5 text-[10px] uppercase tracking-wider text-[color:var(--slate-light)]">
                      Score {r.score}% · meta {r.min}%
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* O que a IA preencheu — só aparece quando a análise rodou para o alvo ativo */}
          {aiApplied[active?.id ?? ""] && (
            <div className="md:col-span-2">
              <section className="glass-card p-4">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h3 className="font-display text-base font-bold">O que a IA preencheu</h3>
                  <span className="rounded-full bg-[color:var(--gold-accent)]/10 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[color:var(--gold-accent)]">
                    {active?.label}
                  </span>
                </div>

                {/* Dados cadastrais vindos da IA */}
                <div className="mb-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
                  {AiInfoChip("Estabelecimento", active?.data.clientInfo.establishmentName)}
                  {AiInfoChip("Empresa", active?.data.clientInfo.company)}
                  {AiInfoChip("CNPJ", active?.data.clientInfo.cnpj)}
                  {AiInfoChip("E-mail", active?.data.clientInfo.email)}
                  {AiInfoChip("WhatsApp", active?.data.clientInfo.whatsapp ?? active?.data.clientInfo.telefone)}
                  {AiInfoChip("Cidade/UF", [active?.data.clientInfo.city, active?.data.clientInfo.uf].filter(Boolean).join("/"))}
                  {AiInfoChip("Nicho", active?.data.clientInfo.niche)}
                  {AiInfoChip("Site", active?.data.clientInfo.targetUrl)}
                </div>

                {/* Tabela por plataforma */}
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-[color:var(--border-card)] text-left text-[10px] uppercase tracking-wider text-[color:var(--slate-light)]">
                        <th className="py-2 pr-3 font-semibold">Plataforma</th>
                        <th className="px-3 py-2 font-semibold">Presença</th>
                        <th className="px-3 py-2 font-semibold">Score</th>
                      </tr>
                    </thead>
                    <tbody>
                      {PLATFORM_KEYS.map((k) => {
                        const exists = active?.data.platforms[k]?.exists ?? "";
                        const score = calcPlatformScore(active?.data.platforms[k], PLATFORM_QUESTIONS[k]);
                        return (
                          <tr key={k} className="border-b border-[color:var(--border-card)]/50">
                            <td className="py-2 pr-3 font-medium">{PLATFORM_LABELS[k]}</td>
                            <td className="px-3 py-2">
                              {exists === "true" ? (
                                <span className="rounded-full bg-[color:var(--success)]/15 px-2 py-0.5 text-[10px] font-bold uppercase text-[color:var(--success)]">Sim</span>
                              ) : exists === "false" ? (
                                <span className="rounded-full bg-[color:var(--danger)]/15 px-2 py-0.5 text-[10px] font-bold uppercase text-[color:var(--danger)]">Não</span>
                              ) : (
                                <span className="text-[10px] text-[color:var(--slate-light)]">—</span>
                              )}
                            </td>
                            <td className="px-3 py-2">
                              <span className="font-display font-bold">{score}%</span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Auditoria textual da IA */}
                {active?.data.aiAudit?.content?.trim() ? (
                  <div className="mt-4">
                    <h4 className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-[color:var(--gold-accent)]">
                      Auditoria · {formatClassificationDate(active.data.aiAudit.date)}
                    </h4>
                    <div className="rounded-xl border border-[color:var(--border-card)] bg-[color:var(--surface-raised)] p-4">
                      {formatContent(active.data.aiAudit.content)}
                    </div>
                  </div>
                ) : null}
              </section>
            </div>
          )}

          <div className="md:col-span-2">
            <section className="glass-card p-4">
              <h3 className="mb-2 font-display text-base font-bold">Salvar análise</h3>
              <p className="mb-3 text-xs text-[color:var(--slate-light)]">
                Gera um novo lead na coluna <strong>Qualificação</strong> do Kanban com o resultado desta análise.
              </p>
              <button className="btn-gold inline-flex items-center gap-2" onClick={save} disabled={saving}>
                {saving ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />}
                {saving ? "Salvando…" : "Salvar análise como lead"}
              </button>
            </section>
          </div>
        </div>
      )}

      {aiModalOpen && (
        <AiAuditModal
          open={aiModalOpen}
          onOpenChange={setAiModalOpen}
          onApplyStage1={onApplyStage1}
          onApplyStage2={onApplyStage2}
        />
      )}

      {successOpen && (
        <SuccessModal
          onClose={() => setSuccessOpen(false)}
          onBackToList={() => {
            setSuccessOpen(false);
            window.location.href = "/progresso";
          }}
        />
      )}
    </div>
  );
}

/* ========================================================================== */
/* Radar data                                                                 */
/* ========================================================================== */

function radarData(targets: Target[]) {
  return PLATFORM_KEYS.map((k) => {
    const row: Record<string, number | string> = { platform: PLATFORM_LABELS[k] };
    targets.forEach((t) => {
      row[t.id] = calcPlatformScore(t.data.platforms[k], PLATFORM_QUESTIONS[k]);
    });
    return row;
  });
}

/* ========================================================================== */
/* Recomendações                                                              */
/* ========================================================================== */

const THRESHOLDS: Partial<
  Record<PlatformKey, { min: number; title: string; desc: string }>
> = {
  gmn: { min: 60, title: "Otimizar Google Meu Negócio", desc: "Ficha NAP, fotos e avaliações abaixo do ideal." },
  instagram: { min: 50, title: "Estruturar Instagram", desc: "Bio, feed e Reels precisam de atenção." },
  facebook: { min: 50, title: "Reativar Facebook", desc: "Página com pouca atualização e engajamento." },
  site: { min: 60, title: "Melhorar o site", desc: "Responsividade/SEO/conversão abaixo do ideal." },
  waze: { min: 60, title: "Corrigir presença no Waze", desc: "Pin/endereço/nome inconsistente." },
  linkedin: { min: 40, title: "Estruturar LinkedIn", desc: "Página corporativa ausente ou fraca." },
  tiktok: { min: 40, title: "Estruturar TikTok", desc: "Perfil sem identidade ou conteúdo." },
};

function buildRecommendations(data: ClassificationData | undefined) {
  if (!data) return [];
  return PLATFORM_KEYS.map((k) => {
    const t = THRESHOLDS[k];
    const score = calcPlatformScore(data.platforms[k], PLATFORM_QUESTIONS[k]);
    if (!t || data.platforms[k]?.exists !== "true" || score >= t.min) return null;
    return { ...t, platform: k, score, severity: score < 35 ? ("Alta" as const) : ("Média" as const) };
  }).filter(Boolean) as { platform: PlatformKey; min: number; title: string; desc: string; score: number; severity: "Alta" | "Média" }[];
}

/* ========================================================================== */
/* Field helpers locais (mesmo padrão de progresso.tsx)                       */
/* ========================================================================== */

function Field({ label, required, error, children }: { label: string; required?: boolean; error?: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[color:var(--slate-light)]">
        <span>{label}</span>
        {required && <span className="text-[color:var(--gold-accent)]">*</span>}
      </label>
      {children}
      {error && <p className="mt-1 text-[11px] text-[color:var(--danger)]">{error}</p>}
    </div>
  );
}

/* ========================================================================== */
/* Chip de info cadastral preenchido pela IA (resultados)                    */
/* ========================================================================== */

function AiInfoChip(label: string, value: string | undefined | null) {
  const text = (value ?? "").trim();
  return (
    <div className="rounded-lg border border-[color:var(--border-card)] bg-[color:var(--surface-raised)] px-2.5 py-1.5">
      <div className="text-[9px] font-bold uppercase tracking-wider text-[color:var(--slate-light)]">{label}</div>
      <div className={`truncate text-xs ${text ? "text-[color:var(--slate-light)]" : "text-[color:var(--slate-light)]/50 italic"}`} title={text}>
        {text || "—"}
      </div>
    </div>
  );
}

/* ========================================================================== */
/* Modal — mesma estrutura de progresso.tsx (roll + a11y)                     */
/* ========================================================================== */

function Modal({
  title,
  subtitle,
  onClose,
  children,
  footer,
  wide,
}: {
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: React.ReactNode;
  footer?: React.ReactNode;
  wide?: boolean;
}) {
  return createPortal(
    <div
      className="fixed inset-0 z-[90] grid min-h-dvh place-items-center overflow-y-auto bg-[color:var(--modal-backdrop)] p-3 backdrop-blur-sm sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`glass-card animate-scale-in my-auto flex w-full ${
          wide ? "max-w-3xl" : "max-w-md"
        } max-h-[calc(100dvh-2rem)] flex-col overflow-hidden shadow-2xl`}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-4 border-b border-[color:var(--border-card)] px-4 py-3 sm:px-6 sm:py-4">
          <div className="min-w-0">
            <h2 className="font-display text-lg font-bold">{title}</h2>
            {subtitle && <p className="mt-1 text-xs text-[color:var(--slate-light)]">{subtitle}</p>}
          </div>
          <button className="rounded-lg p-1 text-[color:var(--slate-light)] transition hover:bg-[color:var(--surface-raised)] hover:text-[color:var(--gold-accent)]" onClick={onClose} aria-label="Fechar">
            <X className="size-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-4 py-4 sm:px-6 sm:py-5">{children}</div>
        {footer && (
          <div className="flex items-center justify-end gap-2 border-t border-[color:var(--border-card)] px-4 py-3 sm:px-6">
            {footer}
          </div>
        )}
      </div>
    </div>,
    document.body
  );
}

/* ========================================================================== */
/* Helpers do fluxo de IA em 2 fases                                          */
/* ========================================================================== */

/** B-02 — evita "sucesso falso": considera útil o retorno da ETAPA 1 apenas
 *  se ao menos UMA plataforma foi avaliada (exists preenchido). clientInfo
 *  isolado ou concorrentes "fantasma" não passam — caso contrário o front
 *  mostraria "sucesso" sem nenhuma plataforma classificada (bug relatado). */
function hasUsefulContent(raw: RawAiResult): boolean {
  const platforms = raw.platforms ?? {};
  const evaluated = PLATFORM_KEYS.filter(
    (k) => platforms[k]?.exists === "true" || platforms[k]?.exists === "false",
  );
  if (evaluated.length > 0) return true;

  // Só aceita clientInfo/concorrentes se as plataformas estiverem VÁZIAS de
  // propósito… mas para a classificação é inútil sem plataformas. Exigir
  // plataformas garante que o usuário vê a classificação de verdade.
  return false;
}

/** Monta um resumo curto da presença digital para a ETAPA 2 (auditoria). */
function summarizePlatforms(
  platforms: Partial<Record<PlatformKey, PlatformData>> | undefined,
): string {
  if (!platforms) return "Nenhuma plataforma avaliada.";
  const parts = PLATFORM_KEYS.map((k) => {
    const p = platforms[k];
    const exists = p?.exists;
    if (exists === "true") {
      const score = calcPlatformScore(p, PLATFORM_QUESTIONS[k]);
      return `${PLATFORM_LABELS[k]}: Sim (score ${score})`;
    }
    if (exists === "false") return `${PLATFORM_LABELS[k]}: Não`;
    return `${PLATFORM_LABELS[k]}: Não avaliado`;
    });
  return parts.join(" · ");
}

/* ========================================================================== */
/* Modal de IA (auto/manual)                                                  */
/* ========================================================================== */

function AiAuditModal({
  open,
  onOpenChange,
  onApplyStage1,
  onApplyStage2,
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  onApplyStage1: (raw: RawAiResult) => void;
  onApplyStage2: (content: string) => void;
}) {
  const runAiMut = useRunClassificationAi();
  const runAuditMut = useRunClassificationAudit();
  const runEvidenceMut = useFetchWebEvidence();
  const aiSettings = useAiSettings();
  const { notify } = useDialogs();
  const [mode, setMode] = useState<"auto" | "manual">("auto");
  const [auto, setAuto] = useState({
    businessName: "",
    cnpj: "",
    websiteUrl: "",
    uf: "",
    city: "",
  });
  const [manual, setManual] = useState<Record<string, string>>({
    gmn: "",
    instagram: "",
    facebook: "",
    site: "",
    linkedin: "",
    tiktok: "",
    cnpjbiz: "",
  });
  const [inlineError, setInlineError] = useState<string | null>(null);
  /** Progresso: 0 idle · 1 buscando na web (Tavily) · 2 analisando negócio · 3 escrevendo auditoria. */
  const [phase, setPhase] = useState<0 | 1 | 2 | 3>(0);

  const cityOptions = citiesForUf(auto.uf);

  const analyze = async () => {
    if (runAiMut.isPending || runAuditMut.isPending || runEvidenceMut.isPending || phase !== 0) return;
    setInlineError(null);

    // Validações específicas por modo.
    if (mode === "auto") {
      if (!auto.cnpj.trim()) {
        setInlineError("CNPJ é obrigatório no modo automático.");
        return;
      }
      if (!auto.uf.trim() || !auto.city.trim()) {
        setInlineError("Selecione UF e Cidade — eles limitam a busca para evitar empresas parecidas em outra região.");
        return;
      }
    } else if (!Object.values(manual).some(Boolean)) {
      setInlineError("Informe ao menos 1 URL no modo manual.");
      return;
    }

    const common = {
      mode,
      businessName: auto.businessName.trim() || undefined,
      cnpj: auto.cnpj.replace(/\D/g, "") || undefined,
      websiteUrl: auto.websiteUrl.trim() || undefined,
      uf: auto.uf.trim() || undefined,
      city: auto.city.trim() || undefined,
      competitorRadiusKm: 3,
      urls: Object.values(manual).filter(Boolean),
    } as const;

    let raw: RawAiResult;
    // ---- Passo 1/3: busca web real (Tavily) — opcional e tolerante ----
    let evidence = "";
    const webOn = aiSettings.data?.webSearchEnabled && aiSettings.data?.hasSearchKey;
    if (webOn) {
      setPhase(1);
      try {
        const ev = await runEvidenceMut.mutateAsync(common);
        evidence = ev.evidence ?? "";
        if (ev.searchFailed) {
          setInlineError(
            "Busca web (Tavily) indisponível no momento — prosseguindo com a IA sem dados da web.",
          );
          notify({
            title: "Busca web indisponível",
            description: "Prosseguindo sem dados reais. Verifique a chave Tavily em Configurações.",
            tone: "gold",
          });
          evidence = "";
        }
      } catch (err) {
        // Tavily falhou mas o fluxo não pode abortar → segue sem evidência.
        setInlineError("Busca web (Tavily) falhou — prosseguindo com a IA sem dados da web.");
        evidence = "";
      }
    }

    try {
      // ---- Passo 2/3: identidade + plataformas + concorrentes ----
      setPhase(2);
      raw = await runAiMut.mutateAsync({ ...common, webEvidence: evidence });

      // Evita sucesso falso (B-02): se não veio nada útil, nada de toast de sucesso.
      if (!hasUsefulContent(raw)) {
        setPhase(0);
        setInlineError(
          "A IA não encontrou dados para este CNPJ/URLs. Confira a chave/modelo em Configurações e o CNPJ informado.",
        );
        notify({
          title: "Sem dados da IA",
          description: "Resultado vazio — confira a chave NVIDIA e o modelo em Configurações.",
          tone: "gold",
        });
        return;
      }
    } catch (err) {
      setPhase(0);
      const msg = err instanceof Error ? err.message : "Erro inesperado na análise com IA.";
      setInlineError(`${msg} (etapa de análise)`);
      notify({ title: "Falha na análise com IA", description: msg, tone: "danger" });
      return;
    }

    try {
      // ---- Passo 3/3: auditoria markdown isolada ----
      setPhase(3);
      const ci = raw.clientInfo ?? {};
      const platformsSummary = summarizePlatforms(raw.platforms);
      const competitorsTxt = (raw.competitors ?? [])
        .filter(Boolean)
        .map((c) => {
          const nm = c.businessName ?? c.name ?? "(sem nome)";
          const loc = [c.city, c.uf].filter(Boolean).join("/");
          const dst = c.distanceKm != null ? `, ~${c.distanceKm}km` : "";
          return `- ${nm} (${loc}${dst})`;
        })
        .join("\n");

      const auditInput: RunClassificationAuditInput = {
        businessName: ci.businessName ?? auto.businessName.trim() ?? "",
        cnpj: common.cnpj,
        city: ci.city ?? auto.city.trim() ?? "",
        uf: ci.uf ?? auto.uf.trim() ?? "",
        platformsSummary,
        competitors: competitorsTxt || undefined,
      };

      const audit = await runAuditMut.mutateAsync(auditInput);
      // Aplica etapa 1 (target principal) — mantém Concordantes/identidade mesmo se a etapa 2 falhar depois.
      onApplyStage1(raw);
      onApplyStage2(audit.content);
      setPhase(0);
      onOpenChange(false);
    } catch (err) {
      // Etapa 1 já pode ser aplicada (progresso parcial — não se perde identidade/plataformas).
      onApplyStage1(raw);
      setPhase(0);
      const msg = err instanceof Error ? err.message : "Erro inesperado ao gerar a auditoria.";
      setInlineError(`${msg} (etapa da auditoria — dados de identidade já foram aplicados)`);
      notify({
        title: "Auditoria parcial",
        description: "Identidade e plataformas foram aplicadas, mas a auditoria falhou. Tente novamente.",
        tone: "gold",
      });
      onOpenChange(false);
    }
  };

  return (
    <Modal
      title="Classificar com IA"
      subtitle="Busca automática (a IA pesquisa pelo CNPJ na região) ou manual (URLs fornecidas)."
      onClose={() => {
        if (phase !== 0) return; // não fecha durante chamada em andamento
        onOpenChange(false);
      }}
      wide
      footer={
        <>
          <button
            className="btn-ghost"
            onClick={() => onOpenChange(false)}
            disabled={runAiMut.isPending || runAuditMut.isPending || runEvidenceMut.isPending}
          >
            Cancelar
          </button>
          <button
            className="btn-gold inline-flex items-center gap-2"
            onClick={analyze}
            disabled={
              runAiMut.isPending ||
              runAuditMut.isPending ||
              runEvidenceMut.isPending ||
              phase !== 0
            }
          >
            {phase !== 0 ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />}
            {phase === 1
              ? "Busca web (Tavily)…"
              : phase === 2
                ? "Passo 2/3 — analisando negócio…"
                : phase === 3
                  ? "Passo 3/3 — escrevendo auditoria…"
                  : "Analisar"}
          </button>
        </>
      }
    >
      <div className="mb-3 flex flex-wrap gap-1">
        {(
          [
            { key: "auto", label: "Busca Automática" },
            { key: "manual", label: "Busca Manual Guiada" },
          ] as const
        ).map((t) => (
          <button
            key={t.key}
            onClick={() => {
              setMode(t.key);
              setInlineError(null);
            }}
            aria-pressed={mode === t.key}
            className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition ${
              mode === t.key
                ? "border-[color:var(--gold-accent)] bg-[color:var(--gold-accent)]/10 text-[color:var(--gold-accent)]"
                : "border-[color:var(--border-card)] text-[color:var(--slate-light)] hover:border-[color:var(--border-glass)]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {inlineError && (
        <div className="mb-3 rounded-lg border border-[color:var(--danger)]/40 bg-[color:var(--danger)]/10 p-3 text-xs text-[color:var(--danger)]">
          {inlineError}
        </div>
      )}

      {mode === "auto" ? (
        <div className="space-y-2.5">
          <Field label="nome do negócio (opcional)" >
            <input className="input-field" placeholder="Ex.: Clínica Odonto Sul — se souber, ajuda a IA" value={auto.businessName} onChange={(e) => setAuto({ ...auto, businessName: e.target.value })} />
          </Field>
          <p className="text-[10px] text-[color:var(--slate-light)]">
            A IA usa o <strong>CNPJ</strong> + <strong>UF</strong> + <strong>Cidade</strong> para identificar a empresa
            exata e evitar empresas parecidas em outra região. Nome e site são apenas dicas opcionais.
          </p>
          <Field label="CNPJ (obrigatório)" required>
            <input
              className="input-field"
              inputMode="numeric"
              placeholder="00.000.000/0000-00"
              value={auto.cnpj}
              onChange={(e) => setAuto({ ...auto, cnpj: maskCpfCnpj(e.target.value) })}
            />
          </Field>
          <Field label="URL do site (opcional)">
            <input className="input-field" inputMode="url" placeholder="https://…" value={auto.websiteUrl} onChange={(e) => setAuto({ ...auto, websiteUrl: e.target.value })} />
          </Field>
          <Field label="UF (obrigatório)" required>
            <select
              className="input-field"
              value={auto.uf}
              onChange={(e) => setAuto({ ...auto, uf: e.target.value, city: "" })}
            >
              <option value="">Selecione o estado…</option>
              {UF_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label} ({o.value})
                </option>
              ))}
            </select>
          </Field>
          <Field label="Cidade (obrigatório)" required>
            <select
              className="input-field"
              value={auto.city}
              onChange={(e) => setAuto({ ...auto, city: e.target.value })}
              disabled={!auto.uf}
            >
              <option value="">{auto.uf ? "Selecione a cidade…" : "Selecione a UF primeiro…"}</option>
              {cityOptions.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </Field>
        </div>
      ) : (
        <div className="space-y-2.5">
          <p className="text-[10px] text-[color:var(--slate-light)]">
            No modo manual a IA analisa SOMENTE as URLs que você informar (não pesquisa livre).
          </p>
          {(
            [
              { key: "gmn", label: "Google Meu Negócio" },
              { key: "instagram", label: "Instagram" },
              { key: "facebook", label: "Facebook" },
              { key: "site", label: "Site" },
              { key: "linkedin", label: "LinkedIn" },
              { key: "tiktok", label: "TikTok" },
              { key: "cnpjbiz", label: "CNPJ.biz" },
            ] as const
          ).map((f) => (
            <Field key={f.key} label={f.label}>
              <input className="input-field" inputMode="url" placeholder="https://…" value={manual[f.key]} onChange={(e) => setManual({ ...manual, [f.key]: e.target.value })} />
            </Field>
          ))}
        </div>
      )}
    </Modal>
  );
}

/* ========================================================================== */
/* Modal de sucesso                                                           */
/* ========================================================================== */

function SuccessModal({ onClose, onBackToList }: { onClose: () => void; onBackToList: () => void }) {
  return (
    <Modal title="Análise salva com sucesso" subtitle="O lead foi criado na coluna Qualificação do Kanban." onClose={onClose}>
      <div className="flex items-center justify-center py-6">
        <span className="grid size-14 place-items-center rounded-full bg-[color:var(--success)]/15 text-[color:var(--success)]">
          <Check className="size-7" />
        </span>
      </div>
      <div className="flex items-center justify-end gap-2">
        <button className="btn-ghost" onClick={onClose}>Fechar</button>
        <button className="btn-gold inline-flex items-center gap-2" onClick={onBackToList}>
          <ArrowLeft className="size-4" /> Voltar para a lista
        </button>
      </div>
    </Modal>
  );
}