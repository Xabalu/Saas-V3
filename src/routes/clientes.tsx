import { createFileRoute } from "@tanstack/react-router";
import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X, Search } from "lucide-react";
import { db, type Client } from "@/lib/db";
import { brl } from "@/lib/utils/currency";

export const Route = createFileRoute("/clientes")({
  head: () => ({
    meta: [
      { title: "Base de Clientes — SaaS Método V3" },
      { name: "description", content: "Lista unificada de leads e clientes com trilha de auditoria completa." },
      { property: "og:title", content: "Base de Clientes" },
      { property: "og:description", content: "Ficha completa e histórico de todas as ações do funil." },
    ],
  }),
  component: ClientesPage,
});

function ClientesPage() {
  const clients = useLiveQuery(() => db.clients.toArray(), []) ?? [];
  const columns = useLiveQuery(() => db.pipelineColumns.toArray(), []) ?? [];
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<Client | null>(null);

  const filtered = clients.filter((c) => {
    const s = q.toLowerCase();
    return !s || c.name.toLowerCase().includes(s) || c.company?.toLowerCase().includes(s) || c.email?.toLowerCase().includes(s);
  }).sort((a, b) => b.updatedAt - a.updatedAt);

  const stageLabel = (k: string) => columns.find((c) => c.key === k)?.label ?? k;

  return (
    <div className="mx-auto max-w-[1400px] p-4 md:p-6">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold md:text-3xl">Base de Clientes</h1>
          <p className="mt-1 text-sm text-[color:var(--slate-light)]">{filtered.length} registros</p>
        </div>
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[color:var(--slate-light)]" />
          <input className="input-field !pl-9 !w-72" placeholder="Buscar por nome, empresa ou e-mail" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
      </div>

      <div className="glass-card overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-[color:var(--border-card)] bg-[color:var(--navy-deep)] text-left text-[10px] font-bold uppercase tracking-widest text-[color:var(--slate-light)]">
              <th className="px-4 py-3">Nome</th>
              <th className="px-4 py-3">Empresa</th>
              <th className="px-4 py-3">Estágio</th>
              <th className="px-4 py-3 text-right">Valor</th>
              <th className="px-4 py-3">Contato</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((c) => (
              <tr key={c.id} onClick={() => setSelected(c)} className="cursor-pointer border-b border-[color:var(--border-card)] transition hover:bg-[color:var(--navy-deep)]">
                <td data-private className="px-4 py-3 font-medium">{c.name}</td>
                <td data-private className="px-4 py-3 text-[color:var(--slate-light)]">{c.company ?? "—"}</td>
                <td className="px-4 py-3 text-xs"><span className="rounded-full bg-[color:var(--navy-deep)] px-2 py-0.5">{stageLabel(c.stage)}</span></td>
                <td className="px-4 py-3 text-right font-semibold text-[color:var(--gold-accent)]">{brl(c.closedValue ?? c.proposalValue ?? c.estimatedValue ?? 0)}</td>
                <td className="px-4 py-3 text-xs text-[color:var(--slate-light)]">{c.whatsapp ?? c.email ?? "—"}</td>
              </tr>
            ))}
            {filtered.length === 0 && <tr><td colSpan={5} className="p-8 text-center text-sm text-[color:var(--slate-light)]">Nenhum registro encontrado.</td></tr>}
          </tbody>
        </table>
      </div>

      {selected && <ClientDetail client={selected} onClose={() => setSelected(null)} columns={columns} />}
    </div>
  );
}

function ClientDetail({ client, onClose, columns }: { client: Client; onClose: () => void; columns: any[] }) {
  const stageLabel = (k?: string) => columns.find((c) => c.key === k)?.label ?? k ?? "—";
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
          <div>
            <h3 className="font-display font-semibold">{client.name}</h3>
            <div className="text-xs text-[color:var(--slate-light)]">{client.company ?? "Sem empresa"}</div>
          </div>
          <button onClick={onClose}><X className="size-4" /></button>
        </div>
        <div className="max-h-[calc(90vh-60px)] overflow-y-auto p-5">
          <section>
            <h4 className="mb-2 font-display text-xs font-bold uppercase tracking-widest text-[color:var(--slate-light)]">Dados Cadastrais</h4>
            <div className="grid grid-cols-2 gap-2 text-sm">
              <Row k="WhatsApp" v={client.whatsapp} />
              <Row k="E-mail" v={client.email} />
              <Row k="CNPJ/CPF" v={client.cpfCnpj} />
              <Row k="Cidade/UF" v={client.city ? `${client.city}/${client.uf ?? ""}` : undefined} />
              <Row k="Estágio" v={stageLabel(client.stage)} />
              <Row k="Responsável" v={client.responsible} />
              <Row k="Valor Estimado" v={client.estimatedValue ? brl(client.estimatedValue) : undefined} />
              <Row k="Valor Fechado" v={client.closedValue ? brl(client.closedValue) : undefined} />
            </div>
          </section>
          <section className="mt-6">
            <h4 className="mb-2 font-display text-xs font-bold uppercase tracking-widest text-[color:var(--slate-light)]">Trilha de Auditoria</h4>
            <div className="space-y-2">
              {client.history.slice().reverse().map((h, i) => (
                <div key={i} className="rounded-md border border-[color:var(--border-card)] bg-[color:var(--navy-deep)] p-3 text-xs">
                  <div className="mb-1 flex items-center justify-between text-[10px] text-[color:var(--slate-light)]">
                    <span>{new Date(h.at).toLocaleString("pt-BR")}</span>
                    <span>por <strong className="text-[color:var(--gold-accent)]">{h.operator}</strong></span>
                  </div>
                  <div>
                    <strong>{h.action}</strong>{h.from && h.to && <> — de <em>{stageLabel(h.from)}</em> para <em>{stageLabel(h.to)}</em></>}
                  </div>
                  {h.delta && Object.keys(h.delta).length > 0 && (
                    <pre className="mt-1 whitespace-pre-wrap text-[10px] text-[color:var(--slate-light)]">{JSON.stringify(h.delta, null, 2)}</pre>
                  )}
                </div>
              ))}
              {client.history.length === 0 && <p className="text-xs text-[color:var(--slate-light)]">Sem histórico.</p>}
            </div>
          </section>
        </div>
      </div>
    </div>,
    document.body
  );
}

function Row({ k, v }: { k: string; v?: string }) {
  return (
    <div>
      <div className="text-[10px] uppercase tracking-wider text-[color:var(--slate-light)]">{k}</div>
      <div className="text-sm">{v ?? "—"}</div>
    </div>
  );
}
