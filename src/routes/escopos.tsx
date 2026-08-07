import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState, useEffect, useRef, forwardRef, useImperativeHandle } from "react";
import { createPortal } from "react-dom";
import { Printer, RotateCcw, Settings2, FileText, User2, Calendar, ShieldCheck, ClipboardList, Plus, Trash2, Star, X, Check, RefreshCw, ArrowUp, ArrowDown, Copy, Code2, Upload, Eraser } from "lucide-react";
import { z } from "zod";
import { DEFAULT_PLANOS_V3, type PlanoComercial, type PlanoVariant } from "@/lib/db";
import {
  useClients,
  usePlanosComerciais,
  useCreatePlanoComercial,
  useUpdatePlanoComercial,
  useDeletePlanoComercial,
  useClearAndSeedPlanosComerciais,
} from "@/hooks/use-turso";
import { useDialogs } from "@/components/app-dialogs";
import { brl } from "@/lib/utils/currency";
import { PlanSheet } from "@/components/plan-sheet";
import { resolveDoc, buildDefaultDoc, type PlanDoc } from "@/lib/plan-doc";

export const Route = createFileRoute("/escopos")({
  validateSearch: (s) => z.object({ clientId: z.union([z.string(), z.number()]).optional() }).parse(s),
  head: () => ({
    meta: [
      { title: "Propostas V3 — Gerador de Escopos Corporativos" },
      { name: "description", content: "Engenharia de Vendas, Tabela Oficial de Planos V3 e Mesa de Viabilidade Matemática." },
      { property: "og:title", content: "Propostas V3 — SaaS Método V3" },
      { property: "og:description", content: "Tabela oficial de planos e mesa de viabilidade matemática do Método V3." },
    ],
  }),
  component: PropostasV3Page,
});

/* ============================================================
   TABELA OFICIAL DE PLANOS V3
   ============================================================ */

type PlanoV3 = PlanoComercial;

const NIVEIS_ACESSO = ["Restrito / Corporativo", "Confidencial", "Público"] as const;
const STATUS_DOC = ["Tabela Oficial V3", "Proposta em Análise", "Versão Preliminar"] as const;

const DEFAULT_CODE = "PLANO 01";

/** Sanitiza HTML colado/importado mantendo estilos, cabeçalhos, fontes e layout, removendo apenas tags de risco (script, embed, etc). */
function sanitizeHtml(html: string): string {
  if (!html || typeof window === "undefined" || typeof DOMParser === "undefined") return html || "";
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, "text/html");

    // Remove apenas elementos com potencial risco de execução de código
    const dangerousTags = doc.querySelectorAll("script, iframe, object, embed, applet");
    dangerousTags.forEach((el) => el.remove());

    // Remove atributos de eventos inline (on*, javascript:)
    const allElements = doc.querySelectorAll("*");
    allElements.forEach((el) => {
      Array.from(el.attributes).forEach((attr) => {
        if (attr.name.toLowerCase().startsWith("on") || attr.value.toLowerCase().startsWith("javascript:")) {
          el.removeAttribute(attr.name);
        }
      });
    });

    const headStyles = doc.head ? doc.head.innerHTML.trim() : "";
    const bodyContent = doc.body ? doc.body.innerHTML.trim() : "";

    if (headStyles) {
      return `<head>${headStyles}</head>\n<body>${bodyContent}</body>`;
    }

    return bodyContent;
  } catch {
    return html || "";
  }
}

/** Detecta a plataforma de anúncios com base no conteúdo HTML importado/colado. */
function detectPlatformFromHtml(html: string): PlanoVariant | null {
  if (!html || typeof html !== "string") return null;
  const lower = html.toLowerCase();
  const hasMeta = lower.includes("meta ads") || lower.includes("instagram") || lower.includes("facebook") || lower.includes("verbameta") || lower.includes("verba_meta") || lower.includes("verba-meta");
  const hasGoogle = lower.includes("google ads") || lower.includes("rede de pesquisa") || lower.includes("pmax") || lower.includes("verbagoogle") || lower.includes("verba_google") || lower.includes("verba-google");

  if (hasMeta && hasGoogle) return "absoluto";
  if (hasMeta && !hasGoogle) return "meta";
  if (hasGoogle && !hasMeta) return "google";
  return null;
}

/** Aplica o HTML no draft ajustando automaticamente a variante e as verbas ativas. */
function applyHtmlWithAutoVariant(currentDraft: PlanoComercial, text: string, fileName?: string): PlanoComercial {
  const detectedVariant = detectPlatformFromHtml(text);
  const variant = detectedVariant || currentDraft.variant;
  const combustivelGoogle = variant === "meta" ? 0 : (Number(currentDraft.combustivelGoogle) || 0);
  const combustivelMeta = variant === "google" ? 0 : (Number(currentDraft.combustivelMeta) || 0);
  const totalVerba = combustivelGoogle + combustivelMeta;
  const price = (Number(currentDraft.assessoria) || 0) + totalVerba;
  const currentDoc = resolveDoc(currentDraft);
  const rows = [...currentDoc.rows];
  if (rows.length >= 4) {
    rows[2] = { ...rows[2], valor: totalVerba };
    rows[3] = { ...rows[3], valor: price };
  }
  return {
    ...currentDraft,
    customHtml: text,
    useCustomHtml: text.trim().length > 0,
    ...(fileName !== undefined ? { htmlFileName: fileName } : {}),
    variant,
    combustivelGoogle,
    combustivelMeta,
    price,
    doc: { ...currentDoc, rows }
  };
}

/** Substitui os tokens {{campo}} do HTML personalizado pelos dados do plano/cliente. */
function applyTokens(
  html: string,
  ctx: { plano: PlanoComercial; cliente: string; data: string; nivel: string; status: string }
): string {
  if (!html) return "";
  const { plano: p } = ctx;
  const cGoogle = p.variant === "meta" ? 0 : (Number(p.combustivelGoogle) || 0);
  const cMeta = p.variant === "google" ? 0 : (Number(p.combustivelMeta) || 0);
  const verbaTotal = cGoogle + cMeta;
  const assessoria = Number(p.assessoria) || 0;
  const mensalidadeCalculada = assessoria + verbaTotal;

  const verbaDescricao = p.variant === "google"
    ? `Google: ${brl(cGoogle)}`
    : p.variant === "meta"
      ? `Meta: ${brl(cMeta)}`
      : `Google: ${brl(cGoogle)} | Meta: ${brl(cMeta)}`;

  const detalheVerba = p.variant === "google"
    ? `Google Ads (Google: ${brl(cGoogle)})`
    : p.variant === "meta"
      ? `Meta Ads (Meta: ${brl(cMeta)})`
      : `Google + Meta (Google: ${brl(cGoogle)} | Meta: ${brl(cMeta)})`;

  const rawMap: Record<string, string> = {
    // Cliente / Empresa
    cliente: ctx.cliente || "—",
    nome_cliente: ctx.cliente || "—",
    empresa: ctx.cliente || "—",
    // Data & Nível & Status
    data: ctx.data,
    data_emissao: ctx.data,
    "data-emissao": ctx.data,
    nivel: ctx.nivel,
    nivel_acesso: ctx.nivel,
    "nivel-acesso": ctx.nivel,
    status: ctx.status,
    status_doc: ctx.status,
    "status-doc": ctx.status,
    // Plano e Foco
    codigo: p.code,
    plano_codigo: p.code,
    "plano-codigo": p.code,
    nome: p.name,
    plano_nome: p.name,
    "plano-nome": p.name,
    subtitulo: p.subtitle,
    tagline: p.tagline,
    foco: p.tagline,
    foco_estrategico: p.tagline,
    "foco-estrategico": p.tagline,
    plataforma: p.variant === "google" ? "Google Ads" : p.variant === "meta" ? "Meta Ads" : "Google + Meta",
    variante: p.variant === "google" ? "Google Ads" : p.variant === "meta" ? "Meta Ads" : "Google + Meta",
    multi: p.multi ? "Sim" : "Não",
    multiunidade: p.multi ? "Sim" : "Não",
    // Valores numéricos formatados em BRL
    mensalidade: brl(mensalidadeCalculada),
    preco: brl(mensalidadeCalculada),
    valor_mensal: brl(mensalidadeCalculada),
    "valor-mensal": brl(mensalidadeCalculada),
    total_mensal: brl(mensalidadeCalculada),
    "total-mensal": brl(mensalidadeCalculada),
    mesa_corrente: brl(mensalidadeCalculada),
    "mesa-corrente": brl(mensalidadeCalculada),
    mesaCorrente: brl(mensalidadeCalculada),
    mesaCorrenteMinima: brl(mensalidadeCalculada),
    mesa_corrente_minima: brl(mensalidadeCalculada),
    "mesa-corrente-minima": brl(mensalidadeCalculada),
    investimento_total: brl(mensalidadeCalculada),
    setup: brl(p.setup),
    taxa_setup: brl(p.setup),
    "taxa-setup": brl(p.setup),
    assessoria: brl(assessoria),
    verbaGoogle: brl(cGoogle),
    verba_google: brl(cGoogle),
    "verba-google": brl(cGoogle),
    combustivel_google: brl(cGoogle),
    verbaMeta: brl(cMeta),
    verba_meta: brl(cMeta),
    "verba-meta": brl(cMeta),
    combustivel_meta: brl(cMeta),
    verbaTotal: brl(verbaTotal),
    verba_total: brl(verbaTotal),
    "verba-total": brl(verbaTotal),
    combustivel_total: brl(verbaTotal),
    verba: brl(verbaTotal),
    detalheVerba,
    detalhe_verba: detalheVerba,
    "detalhe-verba": detalheVerba,
    verbaDetalhe: detalheVerba,
    verba_detalhe: detalheVerba,
    verbaDescricao: verbaDescricao,
    verba_descricao: verbaDescricao,
    "verba-descricao": verbaDescricao,
    combustivel_descricao: verbaDescricao,
  };

  const map: Record<string, string> = {};
  for (const [k, v] of Object.entries(rawMap)) {
    map[k] = v;
    map[k.toLowerCase()] = v;
  }

  return html.replace(/\{\{\s*([a-zA-Z0-9_\-]+)\s*\}\}/g, (m, k: string) => {
    const key = k.toLowerCase();
    return key in map ? map[key] : m;
  });
}

export const HTML_TOKENS = [
  "cliente", "data", "nivel", "status", "codigo", "nome", "subtitulo", "tagline", "foco",
  "plataforma", "multi", "mensalidade", "setup", "assessoria", "verbaGoogle", "verbaMeta", "verbaTotal",
  "detalheVerba", "empresa", "preco", "taxa_setup", "verba_google", "verba_meta", "verba_total", "total_mensal", "mesa_corrente"
];

/** Iframe isolado (srcDoc) para renderizar HTML customizado com suporte total a estilos, CSS, fontes e layout. */
const CustomHtmlIframe = forwardRef<HTMLIFrameElement, { html: string; className?: string }>(
  ({ html, className = "" }, ref) => {
    const internalRef = useRef<HTMLIFrameElement | null>(null);
    useImperativeHandle(ref, () => internalRef.current!, []);

    const fullDoc = useMemo(() => {
      const isFullDoc = /^\s*<!DOCTYPE|^\s*<html/i.test(html);
      const fontPreloads = `
        <link rel="preconnect" href="https://fonts.googleapis.com">
        <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
        <link href="https://fonts.googleapis.com/css2?family=Archivo+Black&family=Hind:wght@300;400;500;600;700&family=Inter:wght@300;400;500;600;700;800&family=Montserrat:wght@300;400;500;600;700;800&family=Poppins:wght@300;400;500;600;700&family=Roboto:wght@300;400;500;700&display=swap" rel="stylesheet">
        <style>
          *, *::before, *::after { box-sizing: border-box; }
          html, body {
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
        </style>
      `;

      if (isFullDoc) {
        if (/<head>/i.test(html)) {
          return html.replace(/<head>/i, `<head>${fontPreloads}`);
        }
        return html;
      }

      if (/<head>[\s\S]*<\/head>/i.test(html)) {
        const headContent = html.match(/<head>([\s\S]*)<\/head>/i)?.[1] || "";
        const bodyContent = html.replace(/<head>[\s\S]*<\/head>/i, "").replace(/<\/?body>/g, "");
        return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  ${fontPreloads}
  ${headContent}
</head>
<body>
  ${bodyContent}
</body>
</html>`;
      }

      return `<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  ${fontPreloads}
</head>
<body>
  ${html}
</body>
</html>`;
    }, [html]);

    useEffect(() => {
      const iframe = internalRef.current;
      if (!iframe) return;

      let observer: MutationObserver | null = null;

      const adjustHeight = () => {
        try {
          if (iframe.contentWindow && iframe.contentDocument?.body) {
            const height = Math.max(
              iframe.contentDocument.body.scrollHeight,
              iframe.contentDocument.documentElement.scrollHeight,
              1122
            );
            iframe.style.height = `${height}px`;
          }
        } catch { }
      };

      iframe.addEventListener("load", adjustHeight);

      const timers = [50, 150, 350, 800, 1500].map((ms) => setTimeout(adjustHeight, ms));

      try {
        if (iframe.contentDocument?.body) {
          observer = new MutationObserver(adjustHeight);
          observer.observe(iframe.contentDocument.body, { childList: true, subtree: true, attributes: true });
        }
      } catch { }

      return () => {
        iframe.removeEventListener("load", adjustHeight);
        timers.forEach(clearTimeout);
        if (observer) observer.disconnect();
      };
    }, [fullDoc]);

    return (
      <iframe
        ref={internalRef}
        srcDoc={fullDoc}
        title="Preview da Proposta HTML"
        className={`w-[210mm] min-h-[297mm] mx-auto block rounded-lg border-0 bg-white shadow-lg transition-all ${className}`}
        sandbox="allow-same-origin allow-modals"
      />
    );
  }
);
CustomHtmlIframe.displayName = "CustomHtmlIframe";

/* ============================================================
   PÁGINA
   ============================================================ */

function PropostasV3Page() {
  const { clientId } = Route.useSearch();
  const { data: clients = [] } = useClients();
  const preSelected = clients.find((c) => String(c.id) === String(clientId));
  const [selectedClientId, setSelectedClientId] = useState<string | number | "">(clientId ?? "");
  const [companyName, setCompanyName] = useState("");
  const [dataEmissao, setDataEmissao] = useState<string>(new Date().toISOString().slice(0, 10));
  const [nivelAcesso, setNivelAcesso] = useState<string>(NIVEIS_ACESSO[0]);
  const [statusDoc, setStatusDoc] = useState<string>(STATUS_DOC[0]);
  const [planoCode, setPlanoCode] = useState<string>("");
  const [managing, setManaging] = useState(false);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  const { data: planos = [] } = usePlanosComerciais();

  useEffect(() => {
    if (!planos.length) return;
    if (planos.some((p) => p.code === planoCode)) return;
    setPlanoCode((planos.find((p) => p.isDefault) ?? planos.find((p) => p.code === DEFAULT_CODE) ?? planos[0])?.code ?? "");
  }, [planos, planoCode]);

  useEffect(() => {
    if (clientId && clients.length > 0 && (!selectedClientId || selectedClientId !== clientId)) {
      const match = clients.find((c) => String(c.id) === String(clientId));
      if (match) setSelectedClientId(match.id!);
    }
  }, [clientId, clients, selectedClientId]);

  const plano = useMemo(() => planos.find((p) => p.code === planoCode) ?? planos[0], [planos, planoCode]);
  const client = selectedClientId ? clients.find((c) => String(c.id) === String(selectedClientId)) : preSelected;
  const clientDisplay = companyName.trim() || client?.company || client?.name || "";

  const handlePrint = () => {
    if (plano?.useCustomHtml && iframeRef.current?.contentWindow) {
      try {
        iframeRef.current.contentWindow.focus();
        iframeRef.current.contentWindow.print();
        return;
      } catch { }
    }
    window.print();
  };

  const restoreDefaults = () => {
    setCompanyName("");
    setDataEmissao(new Date().toISOString().slice(0, 10));
    setNivelAcesso(NIVEIS_ACESSO[0]);
    setStatusDoc(STATUS_DOC[0]);
    setPlanoCode((planos.find((p) => p.isDefault) ?? planos[0])?.code ?? DEFAULT_CODE);
  };

  return (
    <div className="animate-tab-in mx-auto max-w-[1600px] p-4 md:p-6">
      <div className="no-print mb-5 rounded-xl border border-[color:var(--border-card)] bg-[color:var(--navy-surface)] p-5 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <h1 className="font-display text-2xl font-bold md:text-3xl">Propostas V3</h1>
            <p className="mt-1 text-sm text-[color:var(--slate-light)]">
              Engenharia de Vendas, Tabela Oficial de Planos V3 e Mesa de Viabilidade Matemática.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button onClick={restoreDefaults} className="btn-ghost press inline-flex items-center gap-2">
              <RotateCcw className="size-4" /> Restaurar Padrões
            </button>
            <button onClick={handlePrint} className="btn-gold press inline-flex items-center gap-2">
              <Printer className="size-4" /> Gerar PDF Corporativo (A4)
            </button>
          </div>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-[minmax(340px,420px)_1fr]">
        <div className="no-print space-y-5">
          {/* 1. Dados do Cliente / Emissão */}
          <section className="rounded-xl border border-[color:var(--border-card)] bg-[color:var(--navy-surface)] p-5">
            <SectionTitle number="1" label="Dados do Cliente / Emissão" />

            <Field icon={User2} label="Lead/Cliente">
              <select
                className="input-field"
                value={selectedClientId}
                onChange={(e) => setSelectedClientId(e.target.value)}
              >
                <option value="">Selecione um Lead/Cliente</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}{c.company ? ` — ${c.company}` : ""}</option>
                ))}
              </select>
            </Field>

            <Field icon={FileText} label="Nome do Cliente / Empresa no Documento">
              <input
                type="text"
                className="input-field"
                placeholder="Ex: Grupo Empresarial Silva & Cia"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
              />
            </Field>

            <div className="grid grid-cols-2 gap-3">
              <Field icon={Calendar} label="Data Emissão">
                <input type="date" className="input-field" value={dataEmissao} onChange={(e) => setDataEmissao(e.target.value)} />
              </Field>
              <Field icon={ShieldCheck} label="Nível Acesso">
                <select className="input-field" value={nivelAcesso} onChange={(e) => setNivelAcesso(e.target.value)}>
                  {NIVEIS_ACESSO.map((n) => <option key={n}>{n}</option>)}
                </select>
              </Field>
            </div>

            <Field icon={ClipboardList} label="Status do Documento">
              <select className="input-field" value={statusDoc} onChange={(e) => setStatusDoc(e.target.value)}>
                {STATUS_DOC.map((s) => <option key={s}>{s}</option>)}
              </select>
            </Field>
          </section>

          {/* 2. Seleção do Plano Comercial */}
          <section className="rounded-xl border border-[color:var(--border-card)] bg-[color:var(--navy-surface)] p-5">
            <div className="mb-4 flex items-center justify-between">
              <SectionTitle number="2" label="Seleção do Plano Comercial" inline />
              <button onClick={() => setManaging(true)} className="btn-ghost press inline-flex items-center gap-1.5 text-xs">
                <Settings2 className="size-3.5" /> Gerenciar Planos
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 stagger-children">
              {planos.map((p) => {
                const active = p.code === planoCode;
                const hasCustomHtml = p.useCustomHtml && p.customHtml?.trim();
                return (
                  <button
                    key={p.code}
                    type="button"
                    onClick={() => setPlanoCode(p.code)}
                    className={`hover-lift press group text-left rounded-lg border p-3 transition-all relative ${active
                        ? "border-[color:var(--gold-accent)] bg-[color:var(--navy-deep)] shadow-[0_0_0_1px_var(--gold-accent)_inset,var(--shadow-gold)]"
                        : "border-[color:var(--border-card)] bg-[color:var(--navy-deep)]/40 hover:border-[color:var(--border-glass)]"
                      }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <div className={`inline-block rounded-md border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-widest ${active
                          ? "border-[color:var(--gold-accent)] text-[color:var(--gold-accent)]"
                          : "border-[color:var(--border-card)] text-[color:var(--slate-light)]"
                        }`}>{p.code}</div>
                      {p.isDefault && <span className="text-[9px] font-bold uppercase tracking-widest text-[color:var(--gold-accent)]">Padrão</span>}
                    </div>

                    <div className="mt-2 font-display text-[13px] font-bold leading-snug text-[color:var(--text-main)]">
                      {p.name} — {p.subtitle}
                    </div>
                    <div className="mt-1 text-[10px] text-[color:var(--slate-light)]">{p.tagline}</div>

                    {hasCustomHtml && (
                      <div className="mt-2 inline-flex items-center gap-1 rounded border border-[color:var(--success)]/40 bg-[color:var(--success)]/10 px-1.5 py-0.5 text-[9px] font-semibold text-[color:var(--success)]">
                        <Code2 className="size-3" /> HTML Ativo
                      </div>
                    )}

                    <div className="mt-3 flex items-baseline gap-1">
                      <span className={`font-display text-base font-bold ${active ? "text-[color:var(--gold-accent)]" : "text-[color:var(--text-main)]"}`}>{brl(p.price)}</span>
                      <span className="text-[10px] text-[color:var(--slate-light)]">/mês</span>
                    </div>
                  </button>
                );
              })}
              {planos.length === 0 && (
                <p className="col-span-2 rounded-lg border border-dashed border-[color:var(--border-card)] p-5 text-center text-xs text-[color:var(--slate-light)]">
                  Nenhum plano cadastrado. Abra “Gerenciar Planos” para criar ou restaurar a tabela oficial V3.
                </p>
              )}
            </div>
          </section>
        </div>

        {/* ----- RIGHT: A4 PREVIEW ----- */}
        <div className="min-w-0">
          {/* Bar de status */}
          <div className="no-print mb-3 flex items-center justify-between rounded-lg border border-[color:var(--success)]/40 bg-[color:var(--success)]/10 px-4 py-2.5 text-xs">
            <span className="inline-flex items-center gap-2 font-semibold text-[color:var(--success)]">
              <FileText className="size-4" /> Preview — Pronto para Impressão
            </span>
            <span className="text-[color:var(--slate-light)]">
              Pressione <kbd className="rounded border border-[color:var(--border-card)] bg-[color:var(--navy-deep)] px-1.5 py-0.5 font-mono text-[10px]">Ctrl + P</kbd> para exportar em PDF.
            </span>
          </div>

          {/* Wrapper com scroll horizontal para preservar o A4 sem cortar */}
          <div className="a4-scroll overflow-x-auto">
            {plano ? (
              plano.useCustomHtml && plano.customHtml?.trim() ? (
                <CustomHtmlIframe
                  ref={iframeRef}
                  html={sanitizeHtml(
                    applyTokens(plano.customHtml, {
                      plano,
                      cliente: clientDisplay,
                      data: (() => {
                        if (!dataEmissao) return new Date().toLocaleDateString("pt-BR");
                        const d = new Date(dataEmissao + "T00:00:00");
                        return Number.isNaN(d.getTime()) ? dataEmissao : d.toLocaleDateString("pt-BR");
                      })(),
                      nivel: nivelAcesso,
                      status: statusDoc,
                    })
                  )}
                />
              ) : (
                <PlanSheet
                  plano={plano}
                  meta={{ cliente: clientDisplay, dataEmissao, nivelAcesso, statusDoc }}
                />
              )

            ) : (
              <div className="rounded-xl border border-dashed border-[color:var(--border-card)] p-10 text-center text-sm text-[color:var(--slate-light)]">
                Selecione ou cadastre um plano comercial para gerar o documento.
              </div>
            )}
          </div>
        </div>
      </div>

      {managing && <ManagePlanosModal onClose={() => setManaging(false)} />}
    </div>
  );
}

/* ============================================================
   GERENCIAR PLANOS
   ============================================================ */

const VARIANTS: { value: PlanoVariant; label: string }[] = [
  { value: "google", label: "Google Ads" },
  { value: "meta", label: "Meta Ads" },
  { value: "absoluto", label: "Google + Meta" },
];

function ManagePlanosModal({ onClose }: { onClose: () => void }) {
  const { confirm, notify } = useDialogs();
  const { data: planos = [] } = usePlanosComerciais();
  const createPlanoMut = useCreatePlanoComercial();
  const updatePlanoMut = useUpdatePlanoComercial();
  const deletePlanoMut = useDeletePlanoComercial();
  const clearAndSeedMut = useClearAndSeedPlanosComerciais();
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<PlanoComercial | null>(null);
  const [isPending, setIsPending] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // Se o sub-editor de folha estiver aberto, ele cuida do Escape
      if (e.key === "Escape" && !draft) onClose();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [onClose, draft]);

  const startEdit = (p: PlanoComercial) => { setEditingId(p.id!); setDraft({ ...p }); };

  /** Garante um código único (a coluna code tem UNIQUE por owner no banco). */
  const uniqueCode = (base: string) => {
    const taken = new Set(planos.map((p) => p.code.trim().toUpperCase()));
    if (!taken.has(base.trim().toUpperCase())) return base;
    let n = 2;
    while (taken.has(`${base} ${n}`.toUpperCase())) n++;
    return `${base} ${n}`;
  };

  const saveDraft = async () => {
    if (!draft?.id || isPending) return;
    if (typeof document !== "undefined" && document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    if (!draft.code.trim() || !draft.name.trim()) {
      notify({ title: "Preencha código e nome do plano", tone: "danger" });
      return;
    }
    const duplicated = planos.some(
      (p) => p.id !== draft.id && p.code.trim().toUpperCase() === draft.code.trim().toUpperCase()
    );
    if (duplicated) {
      notify({ title: "Já existe um plano com este código", description: draft.code, tone: "danger" });
      return;
    }
    setIsPending(true);
    try {
      await updatePlanoMut.mutateAsync({ id: String(draft.id), patch: draft });
      setEditingId(null);
      setDraft(null);
      notify({ title: "Plano atualizado", description: draft.code, tone: "success" });
    } catch (err: any) {
      notify({ title: "Erro ao atualizar plano", description: err?.message || "Falha ao gravar no banco.", tone: "danger" });
    } finally {
      setIsPending(false);
    }
  };

  const addPlan = async () => {
    if (isPending) return;
    setIsPending(true);
    try {
      const order = planos.length ? Math.max(...planos.map((p) => p.order)) + 1 : 0;
      const id = crypto.randomUUID();
      const newPlanPayload: PlanoComercial = {
        id,
        code: uniqueCode(`PLANO ${String(order + 1).padStart(2, "0")}`),
        name: "Novo Plano V3",
        subtitle: "Unidade Individual",
        variant: "absoluto",
        multi: false,
        tagline: "Google + Meta",
        price: 0,
        setup: 0,
        assessoria: 0,
        combustivelGoogle: 0,
        combustivelMeta: 0,
        order,
        isDefault: false,
      };
      await createPlanoMut.mutateAsync(newPlanPayload);
      startEdit(newPlanPayload);
      notify({ title: "Novo plano criado", description: newPlanPayload.code, tone: "success" });
    } catch (err: any) {
      notify({ title: "Erro ao criar plano", description: err?.message || "Falha ao gravar no banco.", tone: "danger" });
    } finally {
      setIsPending(false);
    }
  };

  const duplicatePlan = async (p: PlanoComercial) => {
    if (isPending) return;
    setIsPending(true);
    try {
      const order = planos.length ? Math.max(...planos.map((x) => x.order)) + 1 : 0;
      const { id: _omit, ...rest } = p;
      await createPlanoMut.mutateAsync({
        ...rest,
        code: uniqueCode(`${p.code} CÓPIA`),
        order,
        isDefault: false,
      } as PlanoComercial);
      notify({ title: "Plano duplicado", description: p.code, tone: "success" });
    } catch (err: any) {
      notify({ title: "Erro ao duplicar plano", description: err?.message || "Falha ao gravar no banco.", tone: "danger" });
    } finally {
      setIsPending(false);
    }
  };


  const movePlan = async (p: PlanoComercial, dir: -1 | 1) => {
    if (isPending) return;
    const idx = planos.findIndex((x) => x.id === p.id);
    const target = planos[idx + dir];
    if (!target) return;
    setIsPending(true);
    try {
      await Promise.all([
        updatePlanoMut.mutateAsync({ id: String(p.id!), patch: { order: target.order } }),
        updatePlanoMut.mutateAsync({ id: String(target.id!), patch: { order: p.order } }),
      ]);
    } catch (err: any) {
      notify({ title: "Erro ao reordenar plano", description: err?.message || "Falha ao atualizar ordem.", tone: "danger" });
    } finally {
      setIsPending(false);
    }
  };

  const importHtmlFile = async (file: File) => {
    if (!draft) return;
    try {
      const text = await file.text();
      setDraft(applyHtmlWithAutoVariant(draft, text, file.name));
      notify({ title: "HTML importado", description: file.name, tone: "success" });
    } catch {
      notify({ title: "Erro ao ler arquivo HTML", tone: "danger" });
    }
  };

  const removePlan = async (p: PlanoComercial) => {
    if (isPending) return;
    const ok = await confirm({
      title: `Excluir o plano “${p.code}”?`,
      description: `${p.name} — ${p.subtitle} deixará de aparecer na seleção de propostas.`,
      confirmLabel: "Excluir plano",
      tone: "danger",
    });
    if (!ok) return;
    setIsPending(true);
    try {
      await deletePlanoMut.mutateAsync(String(p.id!));
      if (editingId === p.id) { setEditingId(null); setDraft(null); }
      notify({ title: "Plano excluído", description: p.code, tone: "success" });
    } catch (err: any) {
      notify({ title: "Erro ao excluir plano", description: err?.message || "Falha ao remover do banco.", tone: "danger" });
    } finally {
      setIsPending(false);
    }
  };

  const setDefault = async (p: PlanoComercial) => {
    if (isPending) return;
    setIsPending(true);
    try {
      for (const x of planos) {
        await updatePlanoMut.mutateAsync({ id: String(x.id!), patch: { isDefault: x.id === p.id } });
      }
      notify({ title: "Plano padrão definido", description: p.code, tone: "gold" });
    } catch (err: any) {
      notify({ title: "Erro ao definir padrão", description: err?.message || "Falha ao gravar no banco.", tone: "danger" });
    } finally {
      setIsPending(false);
    }
  };

  const restoreTable = async () => {
    if (isPending) return;
    const ok = await confirm({
      title: "Restaurar a Tabela Oficial V3?",
      description: "Todos os planos personalizados serão substituídos pelos 6 planos oficiais.",
      confirmLabel: "Restaurar tabela",
      tone: "danger",
    });
    if (!ok) return;
    setIsPending(true);
    try {
      await clearAndSeedMut.mutateAsync(DEFAULT_PLANOS_V3 as PlanoComercial[]);
      setEditingId(null);
      setDraft(null);
      notify({ title: "Tabela Oficial V3 restaurada", tone: "success" });
    } catch (err: any) {
      notify({ title: "Erro ao restaurar tabela", description: err?.message || "Falha no banco.", tone: "danger" });
    } finally {
      setIsPending(false);
    }
  };

  if (typeof document === "undefined") return null;

  return createPortal(
    <div className="animate-tab-in fixed inset-0 z-[95] grid min-h-dvh place-items-center overflow-y-auto bg-[color:var(--modal-backdrop)] p-3 backdrop-blur-sm sm:p-4" onClick={onClose}>
      <div className="glass-card animate-scale-in flex max-h-[calc(100dvh-2rem)] w-full max-w-4xl flex-col overflow-hidden" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label="Gerenciar planos comerciais">
        <div className="flex items-center justify-between gap-3 border-b border-[color:var(--border-card)] px-5 py-3">
          <div className="min-w-0">
            <h3 className="font-display text-base font-bold">Gerenciar Planos Comerciais</h3>
            <p className="truncate text-[11px] text-[color:var(--slate-light)]">Edite valores, defina o plano padrão ou restaure a Tabela Oficial V3.</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <button disabled={isPending} className="btn-ghost inline-flex items-center gap-1.5 text-xs disabled:opacity-50" onClick={restoreTable}><RefreshCw className="size-3.5" /> Restaurar tabela</button>
            <button disabled={isPending} className="btn-gold inline-flex items-center gap-1.5 text-xs disabled:opacity-50" onClick={addPlan}><Plus className="size-3.5" /> Novo plano</button>
            <button className="grid size-8 place-items-center rounded-md border border-[color:var(--border-card)] text-[color:var(--slate-light)] transition hover:text-[color:var(--text-main)]" onClick={onClose} aria-label="Fechar"><X className="size-4" /></button>
          </div>
        </div>

        <div className="space-y-2 overflow-y-auto p-5">
          {planos.map((p) => {
            return (
              <div key={p.id} className="rounded-lg border border-[color:var(--border-card)] bg-[color:var(--navy-deep)] p-3">
                {(
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="rounded border border-[color:var(--border-card)] px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-widest text-[color:var(--slate-light)]">{p.code}</span>
                        {p.isDefault && <span className="text-[9px] font-bold uppercase tracking-widest text-[color:var(--gold-accent)]">Padrão</span>}
                        {p.customHtml?.trim() && (
                          <span className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-widest ${p.useCustomHtml ? "border-[color:var(--success)]/50 text-[color:var(--success)]" : "border-[color:var(--border-card)] text-[color:var(--slate-light)]"}`}>
                            <Code2 className="size-3" /> HTML{p.useCustomHtml ? " ativo" : ""}
                          </span>
                        )}
                      </div>
                      <div className="mt-1 truncate text-sm font-semibold">{p.name} — {p.subtitle}</div>
                      <div className="mt-0.5 text-[11px] text-[color:var(--slate-light)]">
                        {brl(p.price)}/mês · Setup {brl(p.setup)} · Assessoria {brl(p.assessoria)} · Verba {brl(p.combustivelGoogle + p.combustivelMeta)}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <div className="mr-1 flex flex-col gap-0.5">
                        <button disabled={isPending || p.id === planos[0]?.id} onClick={() => movePlan(p, -1)} aria-label="Mover para cima" className="grid size-4 place-items-center rounded border border-[color:var(--border-card)] text-[color:var(--slate-light)] transition hover:text-[color:var(--gold-accent)] disabled:opacity-30">
                          <ArrowUp className="size-3" />
                        </button>
                        <button disabled={isPending || p.id === planos[planos.length - 1]?.id} onClick={() => movePlan(p, 1)} aria-label="Mover para baixo" className="grid size-4 place-items-center rounded border border-[color:var(--border-card)] text-[color:var(--slate-light)] transition hover:text-[color:var(--gold-accent)] disabled:opacity-30">
                          <ArrowDown className="size-3" />
                        </button>
                      </div>
                      <button disabled={isPending} onClick={() => setDefault(p)} aria-pressed={!!p.isDefault} aria-label="Definir como padrão" className={`grid size-8 place-items-center rounded-md border transition disabled:opacity-50 ${p.isDefault ? "border-[color:var(--gold-accent)] bg-[color:var(--gold-accent)]/15 text-[color:var(--gold-accent)]" : "border-[color:var(--border-card)] text-[color:var(--slate-light)] hover:text-[color:var(--gold-accent)]"}`}>
                        <Star className={`size-3.5 ${p.isDefault ? "fill-current" : ""}`} />
                      </button>
                      <button disabled={isPending} onClick={() => duplicatePlan(p)} aria-label="Duplicar plano" className="grid size-8 place-items-center rounded-md border border-[color:var(--border-card)] text-[color:var(--slate-light)] transition hover:text-[color:var(--text-main)] disabled:opacity-50">
                        <Copy className="size-3.5" />
                      </button>
                      <button disabled={isPending} onClick={() => startEdit(p)} className="btn-ghost text-xs disabled:opacity-50">Editar</button>
                      <button disabled={isPending} onClick={() => removePlan(p)} aria-label="Excluir plano" className="grid size-8 place-items-center rounded-md border border-[color:var(--danger)]/40 bg-[color:var(--danger)]/10 text-[color:var(--danger)] transition hover:bg-[color:var(--danger)]/20 disabled:opacity-50">
                        <Trash2 className="size-3.5" />
                      </button>
                    </div>

                  </div>
                )}

              </div>
            );
          })}
          {planos.length === 0 && (
            <p className="rounded-lg border border-dashed border-[color:var(--border-card)] p-8 text-center text-sm text-[color:var(--slate-light)]">Nenhum plano cadastrado.</p>
          )}
        </div>

        {draft && editingId !== null && (
          <PlanSheetEditor
            draft={draft}
            setDraft={setDraft}
            onCancel={() => { setEditingId(null); setDraft(null); }}
            onSave={saveDraft}
            onImportHtml={importHtmlFile}
          />
        )}
      </div>
    </div>,
    document.body
  );
}

function PlanField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <label className="mb-1 block text-[10px] font-bold uppercase tracking-widest text-[color:var(--slate-light)]">{label}</label>
      {children}
    </div>
  );
}

/* ============================================================
   COMPONENTES DO FORMULÁRIO
   ============================================================ */

function SectionTitle({ number, label, inline }: { number: string; label: string; inline?: boolean }) {
  return (
    <div className={inline ? "" : "mb-4"}>
      <div className="font-display text-[11px] font-bold uppercase tracking-[0.18em] text-[color:var(--gold-accent)]">
        {number}. {label}
      </div>
    </div>
  );
}

function Field({ icon: Icon, label, children }: { icon: any; label: string; children: React.ReactNode }) {
  return (
    <div className="mb-3">
      <label className="mb-1 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-widest text-[color:var(--slate-light)]">
        <Icon className="size-3" /> {label}
      </label>
      {children}
    </div>
  );
}


/* ============================================================
   EDITOR EM FOLHA (WYSIWYG A4)
   ============================================================ */

function PlanSheetEditor({
  draft,
  setDraft,
  onCancel,
  onSave,
  onImportHtml,
}: {
  draft: PlanoComercial;
  setDraft: (p: PlanoComercial) => void;
  onCancel: () => void;
  onSave: () => void;
  onImportHtml: (f: File) => void;
}) {
  const { confirm, notify } = useDialogs();
  const [showPanel, setShowPanel] = useState(true);
  const doc: PlanDoc = useMemo(() => resolveDoc(draft), [draft]);

  const handleCancelWithConfirm = async () => {
    const ok = await confirm({
      title: "Descartar edições do plano?",
      description: "As alterações na folha A4 e no HTML personalizado serão perdidas.",
      confirmLabel: "Descartar",
      tone: "danger",
    });
    if (ok) onCancel();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.stopPropagation(); void handleCancelWithConfirm(); }
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") onSave();
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [onCancel, onSave]);

  const handleRestoreDefaultDoc = async () => {
    const ok = await confirm({
      title: "Restaurar conteúdo padrão da folha?",
      description: "Todas as alterações de texto feitas diretamente na folha A4 serão redefinidas.",
      confirmLabel: "Restaurar conteúdo",
      tone: "danger",
    });
    if (ok) {
      setDraft({ ...draft, doc: buildDefaultDoc(draft) });
      notify({ title: "Conteúdo padrão restaurado", tone: "success" });
    }
  };

  const pasteHtmlFromClipboard = async () => {
    try {
      const text = await navigator.clipboard.readText();
      if (!text.trim()) {
        notify({ title: "Área de transferência vazia", tone: "danger" });
        return;
      }
      setDraft(applyHtmlWithAutoVariant(draft, text));
      notify({ title: "HTML colado com sucesso", tone: "success" });
    } catch {
      notify({
        title: "Não foi possível ler da área de transferência",
        description: "Cole o conteúdo HTML diretamente na caixa de texto abaixo.",
        tone: "danger",
      });
    }
  };

  if (typeof document === "undefined") return null;

  return createPortal(
    <div className="animate-tab-in fixed inset-0 z-[110] flex flex-col bg-[color:var(--navy-deep)]">
      {/* Toolbar */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-[color:var(--border-card)] bg-[color:var(--navy-surface)] px-4 py-3">
        <div className="min-w-0">
          <h3 className="font-display text-base font-bold">Editar {draft.code}</h3>
          <p className="truncate text-[11px] text-[color:var(--slate-light)]">
            Clique em qualquer texto da folha para editar. As alterações aparecem no PDF final.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            className="btn-ghost inline-flex items-center gap-1.5 text-xs"
            onClick={handleRestoreDefaultDoc}
          >
            <RefreshCw className="size-3.5" /> Restaurar conteúdo padrão
          </button>
          <button className="btn-ghost inline-flex items-center gap-1.5 text-xs" onClick={() => setShowPanel((v) => !v)}>
            <Settings2 className="size-3.5" /> {showPanel ? "Ocultar" : "Ajustes"} avançados
          </button>
          <button className="btn-ghost text-xs" onClick={onCancel}>Cancelar</button>
          <button className="btn-gold inline-flex items-center gap-1.5 text-xs" onClick={onSave}>
            <Check className="size-3.5" /> Salvar Plano Comercial
          </button>
        </div>
      </div>

      <div className="flex min-h-0 flex-1">
        {/* Folha */}
        <div className="a4-scroll min-w-0 flex-1 overflow-auto bg-[color:var(--navy-deep)] p-6">
          {draft.useCustomHtml && draft.customHtml?.trim() ? (
            <CustomHtmlIframe
              html={sanitizeHtml(
                applyTokens(draft.customHtml, {
                  plano: draft,
                  cliente: "{{cliente}}",
                  data: new Date().toLocaleDateString("pt-BR"),
                  nivel: NIVEIS_ACESSO[0],
                  status: STATUS_DOC[0],
                })
              )}
            />
          ) : (
            <PlanSheet
              plano={draft}
              doc={doc}
              editable
              onChange={(d) => setDraft({ ...draft, doc: d })}
              meta={{
                cliente: "{{cliente}}",
                dataEmissao: new Date().toISOString().slice(0, 10),
                nivelAcesso: NIVEIS_ACESSO[0],
                statusDoc: STATUS_DOC[0],
              }}
            />
          )}
        </div>

        {/* Painel avançado */}
        {showPanel && (
          <aside className="no-print w-[340px] shrink-0 space-y-4 overflow-y-auto border-l border-[color:var(--border-card)] bg-[color:var(--navy-surface)] p-4">
            <div>
              <div className="mb-2 font-display text-[11px] font-bold uppercase tracking-widest text-[color:var(--gold-accent)]">
                Identificação & Valores
              </div>
              <div className="grid gap-2">
                <PlanField label="Código"><input className="input-field" value={draft.code} onChange={(e) => setDraft({ ...draft, code: e.target.value })} /></PlanField>
                <PlanField label="Nome"><input className="input-field" value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} /></PlanField>
                <PlanField label="Subtítulo"><input className="input-field" value={draft.subtitle} onChange={(e) => setDraft({ ...draft, subtitle: e.target.value })} /></PlanField>
                <PlanField label="Plataforma">
                  <select
                    className="input-field"
                    value={draft.variant}
                    onChange={(e) => {
                      const variant = e.target.value as PlanoVariant;
                      const combustivelGoogle = variant === "meta" ? 0 : (Number(draft.combustivelGoogle) || 0);
                      const combustivelMeta = variant === "google" ? 0 : (Number(draft.combustivelMeta) || 0);
                      const totalVerba = combustivelGoogle + combustivelMeta;
                      const price = (Number(draft.assessoria) || 0) + totalVerba;
                      const currentDoc = resolveDoc(draft);
                      const rows = [...currentDoc.rows];
                      if (rows.length >= 4) {
                        rows[2] = { ...rows[2], valor: totalVerba };
                        rows[3] = { ...rows[3], valor: price };
                      }
                      setDraft({
                        ...draft,
                        variant,
                        combustivelGoogle,
                        combustivelMeta,
                        price,
                        doc: { ...currentDoc, rows }
                      });
                    }}
                  >
                    {VARIANTS.map((v) => <option key={v.value} value={v.value}>{v.label}</option>)}
                  </select>
                </PlanField>
                <PlanField label="Tagline"><input className="input-field" value={draft.tagline} onChange={(e) => setDraft({ ...draft, tagline: e.target.value })} /></PlanField>
                <div className="grid grid-cols-2 gap-2">
                  <PlanField label="Mesa Corrente Total (R$)">
                    <input
                      type="number"
                      readOnly
                      disabled
                      className="input-field font-bold text-[color:var(--gold-accent)] bg-slate-900/60 cursor-not-allowed opacity-90 border-amber-500/30"
                      value={(Number(draft.assessoria) || 0) + (draft.variant === "meta" ? 0 : (Number(draft.combustivelGoogle) || 0)) + (draft.variant === "google" ? 0 : (Number(draft.combustivelMeta) || 0))}
                      title="Mesa Corrente Mínima: Soma automática de Assessoria + Verbas de Tráfego"
                    />
                  </PlanField>
                  <PlanField label="Setup (R$)">
                    <input
                      type="number"
                      min={0}
                      className="input-field"
                      value={draft.setup}
                      onChange={(e) => {
                        const setup = Math.max(0, Number(e.target.value) || 0);
                        const currentDoc = resolveDoc(draft);
                        const rows = [...currentDoc.rows];
                        if (rows.length >= 1) {
                          rows[0] = { ...rows[0], valor: setup };
                        }
                        setDraft({ ...draft, setup, doc: { ...currentDoc, rows } });
                      }}
                    />
                  </PlanField>
                  <PlanField label="Assessoria (R$)">
                    <input
                      type="number"
                      min={0}
                      className="input-field"
                      value={draft.assessoria}
                      onChange={(e) => {
                        const assessoria = Math.max(0, Number(e.target.value) || 0);
                        const combustivelGoogle = draft.variant === "meta" ? 0 : (Number(draft.combustivelGoogle) || 0);
                        const combustivelMeta = draft.variant === "google" ? 0 : (Number(draft.combustivelMeta) || 0);
                        const totalVerba = combustivelGoogle + combustivelMeta;
                        const price = assessoria + totalVerba;
                        const currentDoc = resolveDoc(draft);
                        const rows = [...currentDoc.rows];
                        if (rows.length >= 4) {
                          rows[1] = { ...rows[1], valor: assessoria };
                          rows[3] = { ...rows[3], valor: price };
                        }
                        setDraft({ ...draft, assessoria, price, doc: { ...currentDoc, rows } });
                      }}
                    />
                  </PlanField>
                  {draft.variant !== "meta" && (
                    <PlanField label="Verba Google (R$)">
                      <input
                        type="number"
                        min={0}
                        className="input-field"
                        value={draft.combustivelGoogle}
                        onChange={(e) => {
                          const combustivelGoogle = Math.max(0, Number(e.target.value) || 0);
                          const combustivelMeta = draft.variant === "google" ? 0 : (Number(draft.combustivelMeta) || 0);
                          const totalVerba = combustivelGoogle + combustivelMeta;
                          const price = (Number(draft.assessoria) || 0) + totalVerba;
                          const currentDoc = resolveDoc(draft);
                          const rows = [...currentDoc.rows];
                          if (rows.length >= 4) {
                            rows[2] = { ...rows[2], valor: totalVerba };
                            rows[3] = { ...rows[3], valor: price };
                          }
                          setDraft({ ...draft, combustivelGoogle, price, doc: { ...currentDoc, rows } });
                        }}
                      />
                    </PlanField>
                  )}
                  {draft.variant !== "google" && (
                    <PlanField label="Verba Meta (R$)">
                      <input
                        type="number"
                        min={0}
                        className="input-field"
                        value={draft.combustivelMeta}
                        onChange={(e) => {
                          const combustivelMeta = Math.max(0, Number(e.target.value) || 0);
                          const combustivelGoogle = draft.variant === "meta" ? 0 : (Number(draft.combustivelGoogle) || 0);
                          const totalVerba = combustivelGoogle + combustivelMeta;
                          const price = (Number(draft.assessoria) || 0) + totalVerba;
                          const currentDoc = resolveDoc(draft);
                          const rows = [...currentDoc.rows];
                          if (rows.length >= 4) {
                            rows[2] = { ...rows[2], valor: totalVerba };
                            rows[3] = { ...rows[3], valor: price };
                          }
                          setDraft({ ...draft, combustivelMeta, price, doc: { ...currentDoc, rows } });
                        }}
                      />
                    </PlanField>
                  )}
                </div>
                <label className="flex items-center gap-2 text-xs">
                  <input type="checkbox" className="size-4 accent-[color:var(--gold-accent)]" checked={!!draft.multi} onChange={(e) => setDraft({ ...draft, multi: e.target.checked })} />
                  Multiunidade (matriz + unidade)
                </label>
              </div>
              <p className="mt-2 text-[10px] leading-relaxed text-[color:var(--slate-light)]">
                Os valores acima alimentam o CRM. Os números impressos na Mesa de Investimento são editados direto na folha.
              </p>
            </div>

            {/* Documento HTML personalizado */}
            <div className="rounded-lg border border-[color:var(--border-card)] bg-[color:var(--navy-deep)] p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 font-display text-[11px] font-bold uppercase tracking-widest text-[color:var(--gold-accent)]">
                  <Code2 className="size-3.5" /> HTML personalizado
                </div>
                <div className="flex items-center gap-1.5">
                  <button type="button" className="btn-ghost inline-flex items-center gap-1.5 text-[11px]" onClick={pasteHtmlFromClipboard}>
                    <ClipboardList className="size-3.5" /> Colar
                  </button>
                  <label className="btn-ghost inline-flex cursor-pointer items-center gap-1.5 text-[11px]">
                    <Upload className="size-3.5" /> .html
                    <input type="file" accept=".html,.htm,text/html" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) onImportHtml(f); e.target.value = ""; }} />
                  </label>
                  <button className="btn-ghost inline-flex items-center gap-1.5 text-[11px]" onClick={() => setDraft({ ...draft, customHtml: "", htmlFileName: "", useCustomHtml: false })}>
                    <Eraser className="size-3.5" /> Limpar
                  </button>
                </div>
              </div>
              <textarea
                className="input-field mt-2 h-32 resize-y font-mono text-[11px] leading-relaxed"
                spellCheck={false}
                placeholder={'<h1>{{nome}}</h1><p>Cliente: {{cliente}} — {{mensalidade}}/mês</p>'}
                value={draft.customHtml ?? ""}
                onChange={(e) => setDraft(applyHtmlWithAutoVariant(draft, e.target.value))}
              />
              <label className="mt-2 flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  className="size-4 accent-[color:var(--gold-accent)]"
                  checked={!!draft.useCustomHtml}
                  disabled={!draft.customHtml?.trim()}
                  onChange={(e) => setDraft({ ...draft, useCustomHtml: e.target.checked })}
                />
                Usar este HTML no lugar da folha
              </label>
              {draft.htmlFileName && <div className="mt-1 text-[10px] text-[color:var(--slate-light)]">Arquivo: {draft.htmlFileName}</div>}
              <p className="mt-2 text-[10px] leading-relaxed text-[color:var(--slate-light)]">
                Tokens: {HTML_TOKENS.map((t) => `{{${t}}}`).join(" · ")}.
              </p>
            </div>
          </aside>
        )}
      </div>
    </div>,
    document.body
  );
}
