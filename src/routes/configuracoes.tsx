import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import {
  Settings,
  Eye,
  Presentation,
  RotateCcw,
  TrendingUp,
  KeyRound,
  Loader2,
} from "lucide-react";
import { useSettingsStore, type StartupStagePref } from "@/lib/stores/settings-store";
import { useDialogs } from "@/components/app-dialogs";
import { useAiSettings, useSaveAiSettings } from "@/hooks/use-turso";
import { NVIDIA_MODELS, DEFAULT_NVIDIA_MODEL } from "@/lib/classification";

export const Route = createFileRoute("/configuracoes")({
  head: () => ({
    meta: [
      { title: "Configurações — SaaS Método V3" },
      { name: "description", content: "Ajuste o Modo Cliente, o religamento automático e o comportamento de abertura do sistema." },
      { property: "og:title", content: "Configurações do Sistema — Método V3" },
      { property: "og:description", content: "Preferências de privacidade, Modo Palco e abertura do sistema." },
    ],
  }),
  component: SettingsPage,
});

const STARTUP_OPTIONS: { value: StartupStagePref; label: string; desc: string }[] = [
  { value: "ask", label: "Perguntar", desc: "Ao abrir, pergunta se você quer ir direto ao Modo Palco." },
  { value: "always", label: "Sempre abrir no Palco", desc: "Vai direto para o Modo Palco na abertura." },
  { value: "never", label: "Nunca perguntar", desc: "Abre sempre no Dashboard, sem pergunta." },
];

function SettingsPage() {
  const s = useSettingsStore();
  const { confirm, notify } = useDialogs();
  const ai = useAiSettings();
  const saveAiMut = useSaveAiSettings();
  const [keyDraft, setKeyDraft] = useState("");
  const [modelDraft, setModelDraft] = useState<string>(ai.data?.model || DEFAULT_NVIDIA_MODEL);
  const [savingAi, setSavingAi] = useState(false);
  // Modelo personalizado: deixa colar o ID exato da NVIDIA (ex.: interno/gml-5.2)
  // quando não estiver na lista fixa NVIDIA_MODELS.
  const isCustomModel = !NVIDIA_MODELS.some((m) => m.value === modelDraft);
  const [customMode, setCustomMode] = useState<boolean>(isCustomModel);
  const [customDraft, setCustomDraft] = useState<string>(isCustomModel ? modelDraft : "");
  // Tavily — chave de busca web + toggle "buscar dados reais".
  const [tavilyDraft, setTavilyDraft] = useState("");
  const [webSearchDraft, setWebSearchDraft] = useState<boolean>(
    ai.data?.webSearchEnabled ?? false,
  );
  // Não sobrescreve a escolha do usuário quando a query de settings chega (async).
  const modelTouched = useRef(false);
  const webTouched = useRef(false);
  useEffect(() => {
    if (modelTouched.current) return;
    const loaded = ai.data?.model || DEFAULT_NVIDIA_MODEL;
    setModelDraft(loaded);
    setCustomMode(!NVIDIA_MODELS.some((m) => m.value === loaded));
    setCustomDraft(!NVIDIA_MODELS.some((m) => m.value === loaded) ? loaded : "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ai.data?.model]);
  useEffect(() => {
    if (webTouched.current) return;
    setWebSearchDraft(ai.data?.webSearchEnabled ?? false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ai.data?.webSearchEnabled]);

  const handleReset = async () => {
    const ok = await confirm({
      title: "Restaurar configurações padrão?",
      description: "Todas as suas preferências salvas de Modo Cliente e Abertura do Sistema serão redefinidas.",
      confirmLabel: "Restaurar padrões",
      tone: "gold",
    });
    if (!ok) return;
    s.reset();
    notify({ title: "Configurações restauradas", description: "As preferências voltaram aos padrões originais.", tone: "gold" });
  };

  return (
    <div className="mx-auto max-w-[900px] p-4 md:p-6">
      <div className="mb-6 flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-xl border border-[color:var(--border-card)] bg-[color:var(--surface-raised)] text-[color:var(--gold-accent)]">
          <Settings className="size-5" />
        </span>
        <div>
          <h1 className="font-display text-2xl font-bold md:text-3xl">Configurações</h1>
          <p className="mt-1 text-sm text-[color:var(--slate-light)]">Preferências salvas neste dispositivo.</p>
        </div>
        <button className="btn-ghost ml-auto inline-flex items-center gap-2" onClick={handleReset}>
          <RotateCcw className="size-4" /> Restaurar padrões
        </button>
      </div>

      <section className="glass-card p-5">
        <h2 className="flex items-center gap-2 font-display text-sm uppercase tracking-wide">
          <Eye className="size-4 text-[color:var(--gold-accent)]" /> Modo Cliente
        </h2>

        <Toggle
          label="Manter sempre ativo ao abrir o sistema"
          desc="Valores e dados sensíveis já iniciam mascarados."
          checked={s.clientModeOnStartup}
          onChange={(v) => s.set("clientModeOnStartup", v)}
        />

        <Toggle
          label="Religar automaticamente após desativar."
          desc="Se você desligar o Modo Cliente, ele volta sozinho depois do tempo definido."
          checked={s.clientModeAutoReenable}
          onChange={(v) => s.set("clientModeAutoReenable", v)}
        />

        <div className={`mt-4 rounded-xl border border-[color:var(--border-card)] p-4 transition ${s.clientModeAutoReenable ? "" : "pointer-events-none opacity-40"}`}>
          <label htmlFor="mv3-delay" className="text-sm font-medium">
            Tempo até religar: <span className="text-[color:var(--gold-accent)]">{s.clientModeDelay}s</span>
          </label>
          <input
            id="mv3-delay"
            type="range"
            min={5}
            max={120}
            step={5}
            disabled={!s.clientModeAutoReenable}
            value={s.clientModeDelay}
            onChange={(e) => s.set("clientModeDelay", Math.max(5, Math.min(120, Number(e.target.value) || 15)))}
            className="mt-3 w-full accent-[color:var(--gold-accent)] disabled:cursor-not-allowed"
          />
          <div className="mt-1 flex justify-between text-[10px] uppercase tracking-wider text-[color:var(--slate-light)]">
            <span>5s</span><span>120s</span>
          </div>
        </div>
      </section>

      <section className="glass-card mt-5 p-5">
        <h2 className="flex items-center gap-2 font-display text-sm uppercase tracking-wide">
          <TrendingUp className="size-4 text-[color:var(--gold-accent)]" />{" "}
          Rentabilidade
        </h2>
        <div className="mt-4 rounded-xl border border-[color:var(--border-card)] p-4">
          <label htmlFor="mv3-op-cost" className="text-sm font-medium">
            Custo operacional estimado por cliente{" "}
            <span className="text-[color:var(--gold-accent)]">
              R$ {s.operationalCostPerClient.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
            </span>
            /mês
          </label>
          <input
            id="mv3-op-cost"
            type="range"
            min={0}
            max={5000}
            step={50}
            value={s.operationalCostPerClient}
            onChange={(e) => s.set("operationalCostPerClient", Math.max(0, Math.min(5000, Number(e.target.value) || 0)))}
            className="mt-3 w-full accent-[color:var(--gold-accent)]"
          />
          <p className="mt-2 text-[11px] text-[color:var(--slate-light)]">
            Usado no cálculo de margem dos relatórios (receita do cliente −
            custo estimado). Valor estimado, salvo neste dispositivo.
          </p>
        </div>
      </section>

      <section className="glass-card mt-5 p-5">
        <h2 className="flex items-center gap-2 font-display text-sm uppercase tracking-wide">
          <Presentation className="size-4 text-[color:var(--gold-accent)]" /> Abertura do sistema
        </h2>
        <p className="mt-2 text-xs text-[color:var(--slate-light)]">O que acontece quando você abre o sistema.</p>
        <div className="mt-4 grid gap-2 sm:grid-cols-3">
          {STARTUP_OPTIONS.map((o) => (
            <button
              key={o.value}
              onClick={() => {
                s.set("startupStage", o.value);
                notify({ title: "Preferência salva", description: `Abertura definida para: ${o.label}`, tone: "gold" });
              }}
              aria-pressed={s.startupStage === o.value}
              className={`tap rounded-xl border p-3 text-left transition ${
                s.startupStage === o.value
                  ? "border-[color:var(--gold-accent)] bg-[color:var(--gold-accent)]/10"
                  : "border-[color:var(--border-card)] hover:border-[color:var(--border-glass)]"
              }`}
            >
              <div className="text-sm font-semibold">{o.label}</div>
              <div className="mt-1 text-[11px] leading-snug text-[color:var(--slate-light)]">{o.desc}</div>
            </button>
          ))}
        </div>
      </section>

      <section className="glass-card mt-5 p-5">
        <h2 className="flex items-center gap-2 font-display text-sm uppercase tracking-wide">
          <KeyRound className="size-4 text-[color:var(--gold-accent)]" /> IA / Classificação
        </h2>
        <p className="mt-2 text-xs text-[color:var(--slate-light)]">
          Chave do NVIDIA NIM usada na auditoria automática de presença digital. A chave fica apenas no banco de dados e nunca é exibida novamente.
        </p>
        <div className="mt-4 grid gap-3">
          <div>
            <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[color:var(--slate-light)]">
              <span>Chave NVIDIA NIM</span>
              {ai.data?.hasKey && (
                <span className="ml-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-400">
                  Chave configurada ✓
                </span>
              )}
            </label>
            <input
              type="password"
              autoComplete="new-password"
              className="input-field"
              placeholder="nvapi-…"
              value={keyDraft}
              onChange={(e) => setKeyDraft(e.target.value)}
            />
            <p className="mt-1 text-[10px] text-[color:var(--slate-light)]">Deixe em branco para manter a chave atual.</p>
          </div>
          <div>
            <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[color:var(--slate-light)]">
              <span>Modelo</span>
              {modelDraft && !NVIDIA_MODELS.some((m) => m.value === modelDraft) && (
                <span className="ml-1 rounded-full bg-[color:var(--gold-accent)]/15 px-2 py-0.5 text-[10px] font-bold text-[color:var(--gold-accent)]">
                  Personalizado
                </span>
              )}
            </label>

            {!customMode ? (
              <select
                className="input-field"
                value={modelDraft}
                onChange={(e) => {
                  modelTouched.current = true;
                  setModelDraft(e.target.value);
                }}
              >
                {NVIDIA_MODELS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
            ) : (
              <input
                className="input-field"
                autoComplete="off"
                spellCheck={false}
                placeholder="nvidia/… (ID exato do modelo)"
                value={customDraft}
                onChange={(e) => {
                  modelTouched.current = true;
                  setCustomDraft(e.target.value);
                  if (NVIDIA_MODELS.some((m) => m.value === e.target.value)) {
                    setCustomMode(false);
                  }
                }}
                onBlur={() => {
                  if (customDraft.trim()) setModelDraft(customDraft.trim());
                }}
              />
            )}

            <button
              type="button"
              className="mt-1.5 text-[11px] font-semibold text-[color:var(--gold-accent)] hover:underline"
              onClick={() => {
                modelTouched.current = true;
                setCustomMode(!customMode);
                if (!customMode) {
                  setModelDraft(customDraft.trim() || ai.data?.model || DEFAULT_NVIDIA_MODEL);
                } else {
                  setCustomDraft(modelDraft);
                }
              }}
            >
              {customMode ? "← Escolher da lista" : "Usar modelo personalizado"}
            </button>

            <p className="mt-1 text-[10px] text-[color:var(--slate-light)]">
              Modelos internos da NVIDIA (ex.: um "gml 5.2") não aparecem na lista —
              cole aqui o ID exato informado pela NVIDIA.
            </p>
          </div>

          {/* Tavily — busca web real para a IA não inventar dados */}
          <div>
            <label className="mb-1 flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-[color:var(--slate-light)]">
              <span>Tavily API Key (busca web)</span>
              {ai.data?.hasSearchKey && (
                <span className="ml-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-bold text-emerald-400">
                  Busca web configurada ✓
                </span>
              )}
            </label>
            <input
              type="password"
              autoComplete="new-password"
              className="input-field"
              placeholder="tvly-…"
              value={tavilyDraft}
              onChange={(e) => setTavilyDraft(e.target.value)}
            />
            <p className="mt-1 text-[10px] text-[color:var(--slate-light)]">Deixe em branco para manter a chave atual.</p>

            <button
              type="button"
              role="switch"
              aria-checked={webSearchDraft}
              disabled={!ai.data?.hasSearchKey && !tavilyDraft.trim()}
              onClick={() => {
                webTouched.current = true;
                setWebSearchDraft((v) => !v);
              }}
              className={`tap mt-3 flex w-full items-center gap-3 rounded-xl border p-3 text-left transition ${
                webSearchDraft
                  ? "border-[color:var(--gold-accent)] bg-[color:var(--gold-accent)]/10"
                  : "border-[color:var(--border-card)] hover:border-[color:var(--border-glass)]"
              } disabled:cursor-not-allowed disabled:opacity-40`}
            >
              <span
                className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
                  webSearchDraft ? "bg-[color:var(--gold-accent)]" : "bg-[color:var(--surface-raised)] border border-[color:var(--border-card)]"
                }`}
              >
                <span
                  className="inline-block size-4 rounded-full bg-white shadow transition-transform duration-200"
                  style={{ transform: webSearchDraft ? "translateX(24px)" : "translateX(4px)" }}
                />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium">Buscar dados reais na web (Tavily)</span>
                <span className="mt-0.5 block text-[11px] leading-snug text-[color:var(--slate-light)]">
                  Dá à IA dados reais de GMN/Instagram/Facebook do CNPJ antes de classificar.
                  ~5 buscas por análise · free tier ~1k/mês.
                </span>
              </span>
            </button>
          </div>

          <div className="flex justify-end">
            <button
              className="btn-gold inline-flex items-center gap-2"
              disabled={savingAi}
              onClick={async () => {
                setSavingAi(true);
                try {
                  await saveAiMut.mutateAsync({
                    apiKey: keyDraft.trim(),
                    model: modelDraft.trim(),
                    searchKey: tavilyDraft.trim() || undefined,
                    webSearchEnabled: webSearchDraft,
                  });
                  notify({ title: "Configuração de IA salva", tone: "success" });
                  setKeyDraft("");
                  setTavilyDraft("");
                } catch (err) {
                  notify({
                    title: "Erro ao salvar IA",
                    description: err instanceof Error ? err.message : "Falha ao salvar.",
                    tone: "danger",
                  });
                } finally {
                  setSavingAi(false);
                }
              }}
            >
              {savingAi ? <Loader2 className="size-4 animate-spin" /> : <KeyRound className="size-4" />}
              {savingAi ? "Salvando…" : "Salvar configuração de IA"}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}

function Toggle({ label, desc, checked, onChange }: { label: string; desc: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className="tap mt-4 flex w-full items-center gap-4 rounded-xl border border-[color:var(--border-card)] p-4 text-left transition hover:border-[color:var(--border-glass)]"
    >
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-medium">{label}</span>
        <span className="mt-1 block text-[11px] leading-snug text-[color:var(--slate-light)]">{desc}</span>
      </span>
      <span
        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors ${
          checked ? "bg-[color:var(--gold-accent)]" : "bg-[color:var(--surface-raised)] border border-[color:var(--border-card)]"
        }`}
      >
        <span
          className="inline-block size-4 rounded-full bg-white shadow transition-transform duration-200"
          style={{ transform: checked ? "translateX(24px)" : "translateX(4px)" }}
        />
      </span>
    </button>
  );
}
