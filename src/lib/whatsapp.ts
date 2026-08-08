/* ============================================================
   WhatsApp — funções puras (V1 honesta: link wa.me + templates).
   V2 (API WhatsApp Business / OAuth) documentada em docs/whatsapp-v2.md
   ============================================================ */
import type { Client } from "@/lib/db";
import { formatBRDate, formatBRDateTime, parseBRDate } from "@/lib/date-utils";

/** Número de WhatsApp do cliente, priorizando o campo principal. */
export function getClientWhatsapp(c: Client): string {
  const raw = c.whatsapp || c.accountData?.interlocutorWhatsapp || "";
  return raw.replace(/\D/g, "");
}

/** Monta o link wa.me com o texto codificado. */
export function buildWhatsAppLink(phone: string, text: string): string {
  return `https://wa.me/55${phone.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
}

/** Formata um horário de reunião (string "YYYY-MM-DDTHH:mm(:ss)" ou "DD/MM/YYYY HH:mm")
 *  em texto humano pt-BR. Retorna string vazia se não parseável. */
export function formatMeetingText(raw?: string | null): string {
  if (!raw || !raw.trim()) return "";
  const d = new Date(raw.trim());
  if (!Number.isNaN(d.getTime())) {
    return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")} às ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  }
  const br = parseBRDate(raw.trim());
  return br ? formatBRDateTime(br.getTime()) : "";
}

export type WhatsAppTemplateKey =
  "remarcacao" | "convite_r1" | "convite_r2" | "ativacao" | "upsell" | "renovacao" | "nps";

export interface WhatsAppTemplateContext {
  client: Client;
  /** Data/hora da reunião em texto formatado (para remarcação/convites). */
  meetingText?: string;
  /** Prazo da renovação ou upsell em texto formatado. */
  dueText?: string;
}

export interface WhatsAppTemplateDef {
  key: WhatsAppTemplateKey;
  label: string;
  build: (ctx: WhatsAppTemplateContext) => string;
}

export const WHATSAPP_TEMPLATES: WhatsAppTemplateDef[] = [
  {
    key: "remarcacao",
    label: "Remarcação de reunião",
    build: ({ client, meetingText }) =>
      `Olá, ${client.name}! Para sua comodidade, gostaríamos de remarcar nossa reunião para ${meetingText || "uma nova data"}. Podemos confirmar?`,
  },
  {
    key: "convite_r1",
    label: "Convite Reunião 1 (Diagnóstico)",
    build: ({ client, meetingText }) =>
      `Olá, ${client.name}! Vamos fazer nosso diagnóstico comercial em ${meetingText || "breve"}. Confirma sua disponibilidade?`,
  },
  {
    key: "convite_r2",
    label: "Convite Reunião 2 (Proposta)",
    build: ({ client, meetingText }) =>
      `Olá, ${client.name}! Sua proposta comercial está pronta. Podemos apresentá-la em ${meetingText || "breve"}?`,
  },
  {
    key: "ativacao",
    label: "Confirmação de ativação",
    build: ({ client }) =>
      `Olá, ${client.name}! Sua conta foi ativada com sucesso. Qualquer dúvida sobre a operação, é só chamar.`,
  },
  {
    key: "upsell",
    label: "Oferta de upsell",
    build: ({ client }) =>
      `Olá, ${client.name}! Como está o resultado da nossa entrega pontual? Gostaríamos de apresentar como podemos potencializar ainda mais seus resultados com gestão recorrente.`,
  },
  {
    key: "renovacao",
    label: "Aviso de renovação",
    build: ({ client, dueText }) =>
      `Olá, ${client.name}! A renovação do nosso serviço está prevista para ${dueText || "os próximos dias"}. Podemos alinhar a continuidade?`,
  },
  {
    key: "nps",
    label: "Pesquisa de satisfação (NPS)",
    build: ({ client }) =>
      `Olá, ${client.name}! De 0 a 10, o quanto você recomendaria nosso trabalho para outros negócios? Sua opinião é muito valiosa para nós.`,
  },
];

export function getWhatsAppTemplate(key: WhatsAppTemplateKey): WhatsAppTemplateDef {
  return WHATSAPP_TEMPLATES.find((t) => t.key === key) ?? WHATSAPP_TEMPLATES[0];
}

/** Texto do template já aplicado ao contexto do cliente. */
export function applyTemplate(key: WhatsAppTemplateKey, ctx: WhatsAppTemplateContext): string {
  return getWhatsAppTemplate(key).build(ctx);
}

/** Data de renovação (string BR) → texto amigável, ou "" se ausente. */
export function renewalDueText(client: Client): string {
  const r = client.accountData?.renewalDate;
  if (!r) return "";
  const d = parseBRDate(r);
  return d ? formatBRDate(d.getTime()) : r;
}
