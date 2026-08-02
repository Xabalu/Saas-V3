import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { AlertTriangle, CheckCircle2, Info, X } from "lucide-react";

/* ============================================================
   Tipos
   ============================================================ */

export type ConfirmTone = "danger" | "gold" | "info";

export interface ConfirmOptions {
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  cancelLabel?: string;
  tone?: ConfirmTone;
  /** Modo aviso: apenas um botão de OK, resolve sempre como true. */
  acknowledgeOnly?: boolean;
}

export type ToastTone = "success" | "info" | "danger" | "gold";

export interface ToastOptions {
  title: string;
  description?: string;
  tone?: ToastTone;
  duration?: number;
}

interface ToastItem extends ToastOptions {
  id: number;
}

interface DialogsApi {
  confirm: (opts: ConfirmOptions) => Promise<boolean>;
  notify: (opts: ToastOptions) => void;
}

const DialogsContext = createContext<DialogsApi | null>(null);

/**
 * Diálogos e avisos nativos do SaaS — substituem window.confirm / window.alert
 * para que toda interação aconteça dentro da interface do produto.
 */
export function useDialogs(): DialogsApi {
  const ctx = useContext(DialogsContext);
  if (!ctx) {
    // Fallback silencioso: nunca cai em popup do navegador.
    return {
      confirm: async () => false,
      notify: () => {},
    };
  }
  return ctx;
}

/* ============================================================
   Provider
   ============================================================ */

export function AppDialogsProvider({ children }: { children: ReactNode }) {
  const [mounted, setMounted] = useState(false);
  const [dialog, setDialog] = useState<(ConfirmOptions & { id: number }) | null>(null);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const resolverRef = useRef<((v: boolean) => void) | null>(null);
  const seq = useRef(0);

  useEffect(() => setMounted(true), []);

  const settle = useCallback((value: boolean) => {
    resolverRef.current?.(value);
    resolverRef.current = null;
    setDialog(null);
  }, []);

  const confirm = useCallback((opts: ConfirmOptions) => {
    // Se já existir um diálogo aberto, o anterior é cancelado.
    resolverRef.current?.(false);
    seq.current += 1;
    setDialog({ ...opts, id: seq.current });
    return new Promise<boolean>((resolve) => {
      resolverRef.current = resolve;
    });
  }, []);

  const notify = useCallback((opts: ToastOptions) => {
    seq.current += 1;
    const id = seq.current;
    setToasts((t) => [...t.slice(-3), { ...opts, id }]);
    const duration = opts.duration ?? 3200;
    window.setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), duration);
  }, []);

  const api = useMemo<DialogsApi>(() => ({ confirm, notify }), [confirm, notify]);

  return (
    <DialogsContext.Provider value={api}>
      {children}
      {mounted && dialog && <ConfirmDialog key={dialog.id} options={dialog} onSettle={settle} />}
      {mounted &&
        createPortal(
          <div className="mv3-toaster" role="status" aria-live="polite">
            {toasts.map((t) => (
              <Toast key={t.id} toast={t} onClose={() => setToasts((all) => all.filter((x) => x.id !== t.id))} />
            ))}
          </div>,
          document.body,
        )}
    </DialogsContext.Provider>
  );
}

/* ============================================================
   Diálogo de confirmação
   ============================================================ */

function ConfirmDialog({ options, onSettle }: { options: ConfirmOptions; onSettle: (v: boolean) => void }) {
  const tone = options.tone ?? "danger";
  const confirmRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    confirmRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.stopPropagation(); onSettle(options.acknowledgeOnly ?? false); }
      if (e.key === "Enter") { e.preventDefault(); onSettle(true); }
    };
    document.addEventListener("keydown", onKey, true);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey, true);
      document.body.style.overflow = prev;
    };
  }, [onSettle, options.acknowledgeOnly]);

  const Icon = tone === "danger" ? AlertTriangle : tone === "info" ? Info : CheckCircle2;
  const toneColor =
    tone === "danger" ? "var(--danger)" : tone === "info" ? "var(--info)" : "var(--gold-accent)";

  return createPortal(
    <div
      className="fixed inset-0 z-[120] grid min-h-dvh place-items-center bg-[color:var(--modal-backdrop)] p-4 backdrop-blur-sm animate-fade-in-soft"
      onClick={() => onSettle(options.acknowledgeOnly ?? false)}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label={options.title}
        className="glass-card animate-scale-in w-full max-w-[420px] overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start gap-3 px-5 pb-2 pt-5">
          <span
            className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-xl"
            style={{ background: `color-mix(in oklab, ${toneColor} 18%, transparent)`, color: toneColor }}
          >
            <Icon className="size-[18px]" />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="font-display text-base leading-tight">{options.title}</h3>
            {options.description && (
              <div className="mt-1.5 text-sm leading-relaxed text-[color:var(--slate-light)]">{options.description}</div>
            )}
          </div>
          <button
            aria-label="Fechar"
            onClick={() => onSettle(options.acknowledgeOnly ?? false)}
            className="shrink-0 rounded-md p-1 text-[color:var(--slate-light)] transition hover:text-[color:var(--text-main)]"
          >
            <X className="size-4" />
          </button>
        </div>
        <div className="mt-4 flex items-center justify-end gap-2 border-t border-[color:var(--border-card)] bg-[color:var(--navy-deep)]/40 px-5 py-3">
          {!options.acknowledgeOnly && (
            <button className="btn-ghost text-sm" onClick={() => onSettle(false)}>
              {options.cancelLabel ?? "Cancelar"}
            </button>
          )}
          <button
            ref={confirmRef}
            onClick={() => onSettle(true)}
            className={tone === "danger" ? "mv3-btn-danger" : "btn-gold text-sm"}
          >
            {options.confirmLabel ?? (options.acknowledgeOnly ? "Entendi" : "Confirmar")}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/* ============================================================
   Toast
   ============================================================ */

function Toast({ toast, onClose }: { toast: ToastItem; onClose: () => void }) {
  const tone = toast.tone ?? "info";
  const color =
    tone === "success" ? "var(--success)" : tone === "danger" ? "var(--danger)" : tone === "gold" ? "var(--gold-accent)" : "var(--info)";
  const Icon = tone === "danger" ? AlertTriangle : tone === "success" ? CheckCircle2 : Info;
  return (
    <div className="mv3-toast glass-card" style={{ borderColor: `color-mix(in oklab, ${color} 45%, transparent)` }}>
      <span className="mt-0.5 shrink-0" style={{ color }}>
        <Icon className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold leading-tight">{toast.title}</div>
        {toast.description && <div className="mt-0.5 text-xs text-[color:var(--slate-light)]">{toast.description}</div>}
      </div>
      <button aria-label="Fechar aviso" onClick={onClose} className="shrink-0 text-[color:var(--slate-light)] hover:text-[color:var(--text-main)]">
        <X className="size-3.5" />
      </button>
    </div>
  );
}
