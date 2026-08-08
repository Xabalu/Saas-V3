/* ============================================================
   Utilidades de reunião — extraídas de src/routes/dashboard.tsx
   (assinatura idêntica, comportamento idêntico) + link do Google Calendar
   ============================================================ */

export interface NormalizedMeeting {
  clientId: string;
  clientName: string;
  company?: string;
  whatsapp?: string;
  field: "reuniao1Date" | "reuniao2Date";
  typeLabel: "Diagnóstico (R1)" | "Proposta (R2)";
  rawDate: string;
  dateObj: Date;
  dateKey: string;
  timeStr: string;
  formattedDate: string;
  isToday: boolean;
  isPast: boolean;
}

export function parseMeetingItem(
  clientId: string,
  clientName: string,
  company: string | undefined,
  whatsapp: string | undefined,
  field: "reuniao1Date" | "reuniao2Date",
  typeLabel: "Diagnóstico (R1)" | "Proposta (R2)",
  rawDateStr?: string,
): NormalizedMeeting | null {
  if (!rawDateStr || !rawDateStr.trim()) return null;
  const raw = rawDateStr.trim();

  let d = new Date(raw);
  if (isNaN(d.getTime())) {
    if (raw.includes("/")) {
      const parts = raw.split(" ");
      const dateParts = parts[0].split("/");
      if (dateParts.length === 3) {
        const timePart = parts[1] || "10:00";
        d = new Date(
          `${dateParts[2]}-${dateParts[1].padStart(2, "0")}-${dateParts[0].padStart(2, "0")}T${timePart}`,
        );
      }
    }
  }

  if (isNaN(d.getTime())) return null;

  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const dateKey = `${yyyy}-${mm}-${dd}`;

  const hh = String(d.getHours()).padStart(2, "0");
  const min = String(d.getMinutes()).padStart(2, "0");
  const timeStr = `${hh}:${min}`;

  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  const isToday = dateKey === todayStr;
  const isPast = d.getTime() < Date.now() && !isToday;

  return {
    clientId,
    clientName,
    company,
    whatsapp,
    field,
    typeLabel,
    rawDate: raw,
    dateObj: d,
    dateKey,
    timeStr,
    formattedDate: `${dd}/${mm} às ${timeStr}`,
    isToday,
    isPast,
  };
}

/**
 * Link de criação de evento no Google Calendar (conta logada do usuário,
 * sem OAuth). V2 (sync 2-way / API) documentada em docs/google-calendar-v2.md
 */
export function buildCalendarLink(o: {
  title: string;
  start: Date;
  durationMin?: number;
  details?: string;
}): string {
  const fmt = (d: Date) =>
    `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, "0")}${String(d.getDate()).padStart(2, "0")}T${String(d.getHours()).padStart(2, "0")}${String(d.getMinutes()).padStart(2, "0")}00`;
  const end = new Date(o.start.getTime() + (o.durationMin ?? 60) * 60000);
  // Montado manualmente: o Google exige o "/" cru no parâmetro `dates`.
  // text/details usam encodeURIComponent (espaço → %20).
  const params = [
    "action=TEMPLATE",
    `text=${encodeURIComponent(o.title)}`,
    `dates=${fmt(o.start)}/${fmt(end)}`,
  ];
  if (o.details) params.push(`details=${encodeURIComponent(o.details)}`);
  return `https://calendar.google.com/calendar/render?${params.join("&")}`;
}
