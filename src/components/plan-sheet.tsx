import { useEffect, useRef } from "react";
import { Layers, Plus, Trash2, GripVertical } from "lucide-react";
import { brl, brlRaw } from "@/lib/utils/currency";
import type { PlanoComercial } from "@/lib/db";
import { newLine, newRow, resolveDoc, type PlanDoc } from "@/lib/plan-doc";

/* ============================================================
   EDITÁVEL INLINE (contentEditable controlado por DOM)
   ============================================================ */

type EditableProps = {
  value: string;
  onChange?: (v: string) => void;
  editable?: boolean;
  className?: string;
  block?: boolean;
  placeholder?: string;
};

function Editable({ value, onChange, editable, className = "", block, placeholder }: EditableProps) {
  const ref = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (document.activeElement === el) return;
    if (el.innerText !== value) el.innerText = value;
  }, [value]);

  const Tag: any = block ? "div" : "span";

  if (!editable) return <Tag className={className}>{value}</Tag>;

  return (
    <Tag
      ref={ref as any}
      contentEditable
      suppressContentEditableWarning
      spellCheck={false}
      data-placeholder={placeholder}
      onBlur={(e: React.FocusEvent<HTMLElement>) => onChange?.(e.currentTarget.innerText.replace(/\u00a0/g, " "))}
      onKeyDown={(e: React.KeyboardEvent) => {
        if (e.key === "Escape") (e.currentTarget as HTMLElement).blur();
      }}
      className={`sheet-edit ${className}`}
    >
      {value}
    </Tag>
  );
}

function EditableMoney({
  value,
  onChange,
  editable,
  className = "",
}: {
  value: number;
  onChange?: (v: number) => void;
  editable?: boolean;
  className?: string;
}) {
  return (
    <Editable
      editable={editable}
      className={className}
      value={editable ? brlRaw(value) : brl(value)}
      onChange={(txt) => {
        if (!txt || !txt.trim()) {
          onChange?.(0);
          return;
        }
        let cleaned = txt.replace(/[^\d.,-]/g, "").trim();
        let normalized: string;
        if (cleaned.includes(",")) {
          // Vírgula é o separador decimal; pontos são apenas milhar (pt-BR).
          // "1.234,56" → 1234.56 · "1234,56" → 1234.56
          normalized = cleaned.replace(/\./g, "").replace(",", ".");
        } else {
          // Sem vírgula, o ponto é milhar (pt-BR): "1.500" → 1500,
          // nunca decimal (era o bug: "1.234" virava 1,234).
          normalized = cleaned.replace(/\./g, "");
        }
        const n = parseFloat(normalized);
        onChange?.(Number.isFinite(n) ? Math.max(0, n) : 0);
      }}
    />
  );
}

/* ============================================================
   FOLHA A4
   ============================================================ */

export type SheetMeta = {
  cliente: string;
  dataEmissao: string;
  nivelAcesso: string;
  statusDoc: string;
};

export function PlanSheet({
  plano,
  doc: docProp,
  meta,
  editable = false,
  onChange,
}: {
  plano: PlanoComercial;
  doc?: PlanDoc;
  meta: SheetMeta;
  editable?: boolean;
  onChange?: (doc: PlanDoc) => void;
}) {
  const doc = docProp ?? resolveDoc(plano);
  const set = <K extends keyof PlanDoc>(k: K, v: PlanDoc[K]) => onChange?.({ ...doc, [k]: v });

  const dt = (() => {
    const d = new Date(meta.dataEmissao + "T00:00:00");
    return Number.isNaN(d.getTime()) ? meta.dataEmissao : d.toLocaleDateString("pt-BR");
  })();

  return (
    <div className={`a4-page a4-corporate animate-fade-in ${editable ? "a4-editing" : ""}`}>
      {/* HEADER */}
      <header className="flex items-start justify-between gap-4 border-b border-[#0f172a]/15 pb-3">
        <div className="min-w-0">
          <Editable
            block
            editable={editable}
            value={doc.headerTitle}
            onChange={(v) => set("headerTitle", v)}
            className="font-display text-[22px] font-black leading-tight text-[#0f172a]"
          />
          <Editable
            block
            editable={editable}
            value={doc.headerSubtitle}
            onChange={(v) => set("headerSubtitle", v)}
            className="mt-1 text-[10px] font-semibold uppercase tracking-[0.18em] text-[#475569]"
          />
        </div>
        <div className="shrink-0 text-right text-[10px] leading-relaxed text-[#475569]">
          <div>
            <Editable editable={editable} value={doc.labelNivel} onChange={(v) => set("labelNivel", v)} />{" "}
            <strong className="text-[#0f172a]">{meta.nivelAcesso}</strong>
          </div>
          <div>
            <Editable editable={editable} value={doc.labelData} onChange={(v) => set("labelData", v)} />{" "}
            <strong className="text-[#0f172a]">{dt}</strong>
          </div>
          <div>
            <Editable editable={editable} value={doc.labelStatus} onChange={(v) => set("labelStatus", v)} />{" "}
            <strong className="text-[#0f172a]">{meta.statusDoc}</strong>
          </div>
          <div>
            <Editable editable={editable} value={doc.labelRef} onChange={(v) => set("labelRef", v)} />{" "}
            <strong className="text-[#0f172a]">{plano.code}</strong>
          </div>
        </div>
      </header>

      {/* BANNER DO PLANO */}
      <section className="mt-4">
        <Editable
          block
          editable={editable}
          value={doc.docTitle}
          onChange={(v) => set("docTitle", v)}
          className="font-display text-[15px] font-black uppercase tracking-wide text-[#0f172a]"
        />
        {(meta.cliente || editable) && (
          <div className="mt-1 text-[11px] text-[#475569]">
            <Editable editable={editable} value={doc.clienteLabel} onChange={(v) => set("clienteLabel", v)} />{" "}
            <strong className="text-[#0f172a]">{meta.cliente || "—"}</strong>
          </div>
        )}
        <p className="mt-2 text-[11px] leading-relaxed text-[#0f172a]">
          <Editable
            editable={editable}
            value={doc.focoTitle}
            onChange={(v) => set("focoTitle", v)}
            className="font-bold"
          />{" "}
          <Editable
            editable={editable}
            value={doc.foco}
            onChange={(v) => set("foco", v)}
            className="text-[#0f172a]/85"
          />
        </p>
      </section>

      {/* LINHAS DE ENTREGA */}
      <section className="mt-4">
        <div className="flex items-end justify-between gap-3 border-b border-[#c5a880] pb-1">
          <Editable
            editable={editable}
            value={doc.entregasLabel}
            onChange={(v) => set("entregasLabel", v)}
            className="font-display text-[12px] font-black uppercase tracking-[0.15em] text-[#0f172a]"
          />
          {editable && (
            <button
              type="button"
              className="sheet-tool no-print"
              onClick={() => set("lines", [...doc.lines, newLine()])}
            >
              <Plus className="size-3" /> Bloco
            </button>
          )}
        </div>

        <div className="mt-2 space-y-2 text-[11px] leading-relaxed text-[#0f172a]">
          {doc.lines.map((l, i) => (
            <div key={l.id} className="group/line relative break-inside-avoid">
              {editable && (
                <div className="no-print absolute -left-7 top-0 flex flex-col gap-1 opacity-0 transition group-hover/line:opacity-100">
                  <button
                    type="button"
                    className="sheet-tool-icon"
                    title="Mover para cima"
                    onClick={() => {
                      if (i === 0) return;
                      const arr = [...doc.lines];
                      [arr[i - 1], arr[i]] = [arr[i], arr[i - 1]];
                      set("lines", arr);
                    }}
                  >
                    <GripVertical className="size-3" />
                  </button>
                  <button
                    type="button"
                    className="sheet-tool-icon sheet-tool-danger"
                    title="Remover bloco"
                    onClick={() => set("lines", doc.lines.filter((x) => x.id !== l.id))}
                  >
                    <Trash2 className="size-3" />
                  </button>
                </div>
              )}
              <p>
                <Editable
                  editable={editable}
                  value={l.title}
                  onChange={(v) => set("lines", doc.lines.map((x) => (x.id === l.id ? { ...x, title: v } : x)))}
                  className="font-bold text-[#0f172a]"
                />{" "}
                <Editable
                  editable={editable}
                  value={l.body}
                  onChange={(v) => set("lines", doc.lines.map((x) => (x.id === l.id ? { ...x, body: v } : x)))}
                  className="text-[#0f172a]/85"
                />
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* MESA DE INVESTIMENTO */}
      <section className="mt-5">
        <div className="flex items-end justify-between gap-3 border-b border-[#c5a880] pb-1">
          <Editable
            editable={editable}
            value={doc.mesaLabel}
            onChange={(v) => set("mesaLabel", v)}
            className="font-display text-[12px] font-black uppercase tracking-[0.15em] text-[#0f172a]"
          />
          {editable && (
            <button type="button" className="sheet-tool no-print" onClick={() => set("rows", [...doc.rows, newRow()])}>
              <Plus className="size-3" /> Linha
            </button>
          )}
        </div>

        <table className="mt-2 w-full text-[11px]">
          <thead>
            <tr className="border-b border-[#0f172a]/20 text-left text-[#475569]">
              <th className="py-1.5 font-semibold">
                <Editable editable={editable} value={doc.colItem} onChange={(v) => set("colItem", v)} />
              </th>
              <th className="py-1.5 font-semibold">
                <Editable editable={editable} value={doc.colFreq} onChange={(v) => set("colFreq", v)} />
              </th>
              <th className="py-1.5 font-semibold">
                <Editable editable={editable} value={doc.colDet} onChange={(v) => set("colDet", v)} />
              </th>
              <th className="py-1.5 text-right font-semibold">
                <Editable editable={editable} value={doc.colValor} onChange={(v) => set("colValor", v)} />
              </th>
              {editable && <th className="no-print w-6" />}
            </tr>
          </thead>
          <tbody>
            {doc.rows.map((r) => {
              const upd = (patch: Partial<typeof r>) =>
                set("rows", doc.rows.map((x) => (x.id === r.id ? { ...x, ...patch } : x)));
              return (
                <tr key={r.id} className="border-b border-[#0f172a]/10 align-top break-inside-avoid">
                  <td className="py-2 pr-2 text-[#0f172a]">
                    <Editable editable={editable} value={r.item} onChange={(v) => upd({ item: v })} />
                  </td>
                  <td className="py-2 pr-2 text-[#475569]">
                    <Editable editable={editable} value={r.freq} onChange={(v) => upd({ freq: v })} />
                  </td>
                  <td className="py-2 pr-2 text-[#0f172a]/85">
                    <Editable editable={editable} value={r.det} onChange={(v) => upd({ det: v })} />
                  </td>
                  <td className="whitespace-nowrap py-2 text-right font-bold text-[#0f172a]">
                    <EditableMoney editable={editable} value={r.valor} onChange={(v) => upd({ valor: v })} />
                  </td>
                  {editable && (
                    <td className="no-print py-2 pl-1">
                      <button
                        type="button"
                        className="sheet-tool-icon sheet-tool-danger"
                        title="Remover linha"
                        onClick={() => set("rows", doc.rows.filter((x) => x.id !== r.id))}
                      >
                        <Trash2 className="size-3" />
                      </button>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      {/* PERCEPÇÃO DE NEGÓCIO */}
      <section className="mt-4 rounded-md border border-[#c5a880]/40 bg-[#c5a880]/10 p-3 text-[10.5px] italic leading-relaxed text-[#0f172a]">
        <Layers className="mr-1 inline size-3 text-[#a17a4a]" />
        <Editable
          editable={editable}
          value={doc.insightTitle}
          onChange={(v) => set("insightTitle", v)}
          className="font-bold not-italic"
        />{" "}
        <Editable editable={editable} value={doc.insight} onChange={(v) => set("insight", v)} />
      </section>

      {/* RODAPÉ */}
      <footer className="mt-6 flex items-center justify-between gap-3 border-t border-[#0f172a]/15 pt-2 text-[9px] uppercase tracking-widest text-[#475569]">
        <Editable editable={editable} value={doc.footerLeft} onChange={(v) => set("footerLeft", v)} />
        <Editable editable={editable} value={doc.footerRight} onChange={(v) => set("footerRight", v)} />
      </footer>
    </div>
  );
}
