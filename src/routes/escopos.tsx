import { createFileRoute } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useState } from "react";
import { Printer, Copy, Save } from "lucide-react";
import { z } from "zod";
import { db } from "@/lib/db";
import { brl, parseBRLInput } from "@/lib/utils/currency";

export const Route = createFileRoute("/escopos")({
  validateSearch: (s) => z.object({ clientId: z.number().optional() }).parse(s),
  head: () => ({
    meta: [
      { title: "Gerador de Escopos V3 — SaaS Método V3" },
      { name: "description", content: "Gerador de propostas comerciais em formato A4 corporativo, prontas para PDF." },
      { property: "og:title", content: "Gerador de Escopos V3" },
      { property: "og:description", content: "Propostas A4 corporativas com simulador de investimento." },
    ],
  }),
  component: EscoposPage,
});

interface ScopeItem { id: string; category: string; title: string; done: boolean }

function EscoposPage() {
  const { clientId } = Route.useSearch();
  const client = useLiveQuery(() => async () => (clientId ? await db.clients.get(clientId) : undefined), [clientId]);
  const planos = useLiveQuery(() => db.planosEscopos.toArray(), []) ?? [];
  const [title, setTitle] = useState("Proposta Comercial");
  const [items, setItems] = useState<ScopeItem[]>([
    { id: "1", category: "Estratégia", title: "Diagnóstico inicial e mapeamento de processos", done: true },
    { id: "2", category: "Estratégia", title: "Definição de KPIs e metas mensais", done: true },
    { id: "3", category: "Execução", title: "Implementação de playbook comercial", done: true },
    { id: "4", category: "Execução", title: "Treinamento de equipe (4h)", done: true },
    { id: "5", category: "Acompanhamento", title: "Reuniões semanais de acompanhamento", done: false },
  ]);
  const [selectedPlan, setSelectedPlan] = useState<number | null>(null);
  const [installments, setInstallments] = useState(1);

  useEffect(() => { if (planos.length && selectedPlan === null) setSelectedPlan(planos.find((p) => p.isDefault)?.id ?? planos[0].id ?? null); }, [planos, selectedPlan]);

  const plano = planos.find((p) => p.id === selectedPlan);
  const price = plano?.price ?? 0;

  const copyLink = () => {
    navigator.clipboard.writeText(window.location.href);
    alert("Link copiado!");
  };

  return (
    <div className="mx-auto max-w-[1400px] p-4 md:p-6">
      <div className="no-print mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold md:text-3xl">Gerador de Escopos V3</h1>
          <p className="mt-1 text-sm text-[color:var(--slate-light)]">Proposta comercial em formato A4 corporativo pronta para impressão ou PDF.</p>
        </div>
        <div className="flex gap-2">
          <button className="btn-ghost inline-flex items-center gap-2" onClick={copyLink}><Copy className="size-4" /> Copiar Link</button>
          <button className="btn-ghost inline-flex items-center gap-2"><Save className="size-4" /> Salvar Modelo</button>
          <button className="btn-gold inline-flex items-center gap-2" onClick={() => window.print()}><Printer className="size-4" /> Imprimir / PDF</button>
        </div>
      </div>

      <div className="no-print mb-4 grid gap-3 rounded-lg border border-[color:var(--border-card)] bg-[color:var(--navy-surface)] p-4 md:grid-cols-3">
        <div>
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[color:var(--slate-light)]">Título</label>
          <input className="input-field" value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[color:var(--slate-light)]">Plano</label>
          <select className="input-field" value={selectedPlan ?? ""} onChange={(e) => setSelectedPlan(Number(e.target.value))}>
            {planos.map((p) => <option key={p.id} value={p.id}>{p.name} — {brl(p.price)}</option>)}
          </select>
        </div>
        <div>
          <label className="mb-1 block text-xs font-semibold uppercase tracking-wider text-[color:var(--slate-light)]">Parcelas</label>
          <input type="number" min={1} max={12} className="input-field" value={installments} onChange={(e) => setInstallments(Number(e.target.value))} />
        </div>
      </div>

      <div className="a4-page">
        <header className="border-b-2 border-[color:var(--gold-accent)] pb-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="font-display text-[10px] font-bold uppercase tracking-[0.4em] text-[color:var(--gold-accent)]">SaaS Método V3</div>
              <h1 className="mt-1 font-display text-2xl font-bold">{title}</h1>
            </div>
            <div className="text-right text-[10px] text-[color:var(--slate-light)]">
              <div>Data: {new Date().toLocaleDateString("pt-BR")}</div>
              <div>Nº {String(Date.now()).slice(-6)}</div>
            </div>
          </div>
          {client && (
            <div className="mt-4 grid grid-cols-2 gap-2 text-xs">
              <div><span className="text-[color:var(--slate-light)]">Cliente:</span> <strong>{client.name}</strong></div>
              {client.company && <div><span className="text-[color:var(--slate-light)]">Empresa:</span> {client.company}</div>}
              {client.cpfCnpj && <div><span className="text-[color:var(--slate-light)]">CNPJ/CPF:</span> {client.cpfCnpj}</div>}
              {client.whatsapp && <div><span className="text-[color:var(--slate-light)]">Contato:</span> {client.whatsapp}</div>}
            </div>
          )}
        </header>

        <section className="mt-6">
          <h2 className="mb-3 font-display text-sm font-bold uppercase tracking-widest text-[color:var(--gold-accent)]">Escopo de Serviços</h2>
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b border-[color:var(--border-card)] text-left text-[color:var(--slate-light)]">
                <th className="w-8 py-1.5"></th>
                <th className="w-32 py-1.5">Categoria</th>
                <th className="py-1.5">Entregável</th>
              </tr>
            </thead>
            <tbody>
              {items.map((it) => (
                <tr key={it.id} className="border-b border-[color:var(--border-card)]">
                  <td className="py-2"><input type="checkbox" checked={it.done} onChange={(e) => setItems(items.map((x) => x.id === it.id ? { ...x, done: e.target.checked } : x))} className="accent-[color:var(--gold-accent)]" /></td>
                  <td className="py-2 text-[color:var(--slate-light)]">{it.category}</td>
                  <td className="py-2">{it.title}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="mt-8">
          <h2 className="mb-3 font-display text-sm font-bold uppercase tracking-widest text-[color:var(--gold-accent)]">Investimento & Condições</h2>
          <div className="grid grid-cols-3 gap-3">
            {planos.map((p) => (
              <div key={p.id} className={`rounded-lg border p-3 text-center ${p.id === selectedPlan ? "border-[color:var(--gold-accent)] bg-[color:var(--navy-deep)]" : "border-[color:var(--border-card)]"}`}>
                <div className="font-display text-xs font-bold uppercase tracking-widest text-[color:var(--gold-accent)]">{p.name}</div>
                <div className="mt-2 font-display text-lg font-bold">{brl(p.price)}</div>
                <div className="mt-1 text-[10px] text-[color:var(--slate-light)]">{p.description}</div>
              </div>
            ))}
          </div>
          {plano && (
            <div className="mt-4 rounded-md bg-[color:var(--navy-deep)] p-3 text-xs">
              Investimento total: <strong>{brl(price)}</strong> — {installments}x de <strong>{brl(price / installments)}</strong>
            </div>
          )}
        </section>

        <section className="mt-10">
          <h2 className="mb-3 font-display text-sm font-bold uppercase tracking-widest text-[color:var(--gold-accent)]">Aceite & Assinatura</h2>
          <div className="grid grid-cols-2 gap-6 pt-8">
            <div className="border-t border-[color:var(--text-main)] pt-2 text-center text-[10px]">Cliente {client?.name ? `— ${client.name}` : ""}</div>
            <div className="border-t border-[color:var(--text-main)] pt-2 text-center text-[10px]">Responsável Comercial</div>
          </div>
        </section>
      </div>
    </div>
  );
}
