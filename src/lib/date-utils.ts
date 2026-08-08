/* ============================================================
   Utilidades de data — funções puras, testáveis via node
   ============================================================ */

/**
 * Converte uma data em string BR (ex.: "12/05/2026" ou "12/05/2026 14:30")
 * para um Date local. Retorna null se a string não for parseável —
 * nunca lança (fallback seguro para campos legados como `renewalDate`).
 */
export function parseBRDate(s: string): Date | null {
  if (!s || typeof s !== "string") return null;
  const raw = s.trim();
  if (!raw) return null;

  const match = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?:\s+(\d{1,2}):(\d{2}))?$/);
  if (!match) return null;

  const [, dd, mm, yyyy, hh, mi] = match;
  const day = Number(dd);
  const month = Number(mm);
  const year = Number(yyyy);
  const hour = hh !== undefined ? Number(hh) : 0;
  const minute = mi !== undefined ? Number(mi) : 0;

  const date = new Date(year, month - 1, day, hour, minute, 0, 0);
  // Rejeita datas impossíveis que o JS "normaliza" (ex.: 31/02 → 02/03).
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) {
    return null;
  }
  return date;
}

/** `epoch` (ms) → "dd/mm/aaaa" no fuso local. */
export function formatBRDate(epoch: number): string {
  const d = new Date(epoch);
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${d.getFullYear()}`;
}

/** `epoch` (ms) → "dd/mm/aaaa às HH:MM" no fuso local. */
export function formatBRDateTime(epoch: number): string {
  const d = new Date(epoch);
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  return `${dd}/${mm}/${d.getFullYear()} às ${hh}:${mi}`;
}

/**
 * Dias entre hoje e uma data BR (string). Positivo = futuro,
 * negativo = vencida, null = não parseável.
 */
export function daysUntilRenewal(s: string, now: number = Date.now()): number | null {
  const date = parseBRDate(s);
  if (!date) return null;
  const startOfToday = new Date(now);
  startOfToday.setHours(0, 0, 0, 0);
  const target = new Date(date);
  target.setHours(0, 0, 0, 0);
  return Math.round((target.getTime() - startOfToday.getTime()) / 86400000);
}

/** Dias completos entre `epoch` (evento) e agora. */
export function daysSince(epoch: number, now: number = Date.now()): number {
  if (!Number.isFinite(epoch)) return 0;
  return Math.max(0, Math.floor((now - epoch) / 86400000));
}

/** Chave de mês "YYYY-MM" (local) a partir de um epoch. */
export function monthKeyOf(epoch: number): string {
  const d = new Date(epoch);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
