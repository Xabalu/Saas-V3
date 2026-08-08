/* ============================================================
   WhatsAppModal — envio padronizado via link wa.me (V1 honesta)
   - select de template → textarea editável → "Abrir no WhatsApp"
   - "Registrar envio" grava history action "WhatsApp: {templateKey}"
   V2 (API WhatsApp Business) documentada em docs/whatsapp-v2.md
   ============================================================ */
import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { MessageSquare, X, Check, ExternalLink } from "lucide-react";
import type { Client } from "@/lib/db";
import { useDialogs } from "@/components/app-dialogs";
import {
  buildWhatsAppLink,
  getClientWhatsapp,
  applyTemplate,
  WHATSAPP_TEMPLATES,
  renewalDueText,
  formatMeetingText,
  type WhatsAppTemplateKey,
} from "@/lib/whatsapp";
import { useUpdateClient } from "@/hooks/use-turso";
import type { NormalizedMeeting } from "@/lib/meeting-utils";

export function WhatsAppModal({
  client,
  meeting,
  defaultTemplate,
  onClose,
}: {
  client: Client | null;
  meeting?: NormalizedMeeting;
  defaultTemplate?: WhatsAppTemplateKey;
  onClose: () => void;
}) {
  const { notify } = useDialogs();
  const updateClientMut = useUpdateClient();
  const [templateKey, setTemplateKey] = useState<WhatsAppTemplateKey>(
    defaultTemplate ?? "convite_r1",
  );
  const [text, setText] = useState("");
  const [registered, setRegistered] = useState(false);

  const phone = getClientWhatsapp(client ?? ({} as Client));

  // Contexto do template (dados do cliente + reunião, quando houver)
  const ctx = useMemo(() => {
    const c = client ?? ({} as Client);
    return {
      client: c,
      meetingText: meeting
        ? formatMeetingText(meeting.rawDate)
        : c.reuniao1Date || c.reuniao2Date
          ? formatMeetingText(c.reuniao2Date || c.reuniao1Date)
          : "",
      dueText: renewalDueText(c),
    };
  }, [client, meeting]);

  useEffect(() => {
    setText(applyTemplate(templateKey, ctx));
  }, [templateKey, ctx]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const link = buildWhatsAppLink(phone, text);

  const handleRegister = async () => {
    if (!client?.id) return;
    try {
      await updateClientMut.mutateAsync({
        id: String(client.id),
        patch: {},
        newHistory: [
          {
            at: Date.now(),
            operator: "Operador",
            action: `WhatsApp: ${templateKey}`,
            delta: phone ? { template: templateKey, phone } : { template: templateKey },
          },
        ],
      });
      setRegistered(true);
      notify({
        title: "Envio registrado",
        description: `Template ${templateKey} → ${client.name}`,
        tone: "success",
      });
    } catch (err: any) {
      notify({ title: "Erro ao registrar envio", description: err?.message, tone: "danger" });
    }
  };

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Enviar WhatsApp"
      className="fixed inset-0 z-[120] grid min-h-dvh place-items-center overflow-y-auto bg-[color:var(--modal-backdrop)] p-3 backdrop-blur-sm sm:p-4 animate-tab-in"
      onClick={onClose}
    >
      <div
        className="glass-card animate-scale-in max-h-[calc(100dvh-2rem)] w-full max-w-lg overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-[color:var(--border-card)] px-5 py-4">
          <div className="flex items-center gap-2">
            <MessageSquare className="size-4 text-emerald-400" />
            <h3 className="font-display text-base font-bold uppercase">Enviar WhatsApp</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 text-[color:var(--slate-light)] hover:text-[color:var(--text-main)]"
            aria-label="Fechar"
          >
            <X className="size-4" />
          </button>
        </div>

        <div className="space-y-4 px-5 pb-5 pt-4">
          <div className="rounded-lg border border-[color:var(--border-card)] bg-[color:var(--navy-deep)]/80 p-3 text-xs">
            <div className="font-bold text-[color:var(--text-main)]">{client?.name ?? "—"}</div>
            <div className="text-[11px] text-[color:var(--slate-light)]">
              {client?.company || "Pessoa Física / Empresa"}
            </div>
            <div className="mt-1.5 font-mono text-[11px] text-emerald-400">
              {phone ? `+55 ${phone}` : "Sem número de WhatsApp cadastrado"}
            </div>
            {meeting && (
              <div className="mt-1.5 text-[10px] text-[color:var(--gold-accent)]">
                Reunião: {meeting.typeLabel} · {meeting.formattedDate}
              </div>
            )}
          </div>

          <div>
            <label className="input-label">Modelo de mensagem</label>
            <select
              className="input-field"
              value={templateKey}
              onChange={(e) => setTemplateKey(e.target.value as WhatsAppTemplateKey)}
            >
              {WHATSAPP_TEMPLATES.map((t) => (
                <option key={t.key} value={t.key}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="input-label">Mensagem (editável)</label>
            <textarea
              className="input-field h-32 resize-y"
              value={text}
              onChange={(e) => setText(e.target.value)}
            />
          </div>

          {!phone && (
            <p className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-400">
              Cadastre o WhatsApp na ficha técnica para habilitar o envio.
            </p>
          )}

          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[color:var(--border-card)] pt-4">
            <a
              href={link}
              target="_blank"
              rel="noreferrer"
              className="btn-ghost inline-flex items-center gap-2 text-xs text-emerald-400 border border-emerald-500/30 hover:bg-emerald-500/10"
            >
              <ExternalLink className="size-3.5" /> Abrir no WhatsApp
            </a>
            <button
              type="button"
              onClick={() => void handleRegister()}
              disabled={registered || !client?.id}
              className="btn-gold inline-flex items-center gap-1.5 text-xs font-semibold"
            >
              <Check className="size-3.5" /> {registered ? "Envio registrado" : "Registrar envio"}
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
