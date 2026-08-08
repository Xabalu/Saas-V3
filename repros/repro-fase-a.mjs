// Repro Node — Fase A (funções puras)
// Roda com: node repros/repro-fase-a.mjs
import { createJiti } from "jiti";

const jiti = createJiti(import.meta.url, { alias: { "@": "/Users/danielferreira/Downloads/Saas-V3/src" } });

const { computeActivation } = await jiti.import("../src/lib/activation.ts");
const { computeChurnAlerts, countCritical } = await jiti.import("../src/lib/churn.ts");
const { actionLabel, formatHistoryDelta } = await jiti.import("../src/lib/history-format.ts");
const { buildHistorySeries, computeLtv, profitMargin, buildConversionFunnel } = await jiti.import("../src/lib/analytics.ts");
const { getClientWhatsapp, buildWhatsAppLink, applyTemplate } = await jiti.import("../src/lib/whatsapp.ts");
const { buildCalendarLink, parseMeetingItem } = await jiti.import("../src/lib/meeting-utils.ts");
const { computeNps, npsBucket, computeNpsStats } = await jiti.import("../src/lib/nps.ts");
const { parseBRDate, daysUntilRenewal, monthKeyOf } = await jiti.import("../src/lib/date-utils.ts");

let pass = 0;
let fail = 0;
function check(label, actual, expected) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (ok) pass++;
  else { fail++; console.log(`✗ ${label}\n   esperado: ${JSON.stringify(expected)}\n   obtido:   ${JSON.stringify(actual)}`); }
}

// ── F1: computeActivation ────────────────────────────────────────────
const a3 = computeActivation({ googleAdsId: "123", gtmGa4Id: "GTM-X", paymentMethod: "PIX" });
check("F1 done=3", a3.done, 3);
check("F1 total=8", a3.total, 8);
check("F1 not complete", a3.complete, false);
const full = {
  websiteUrl: "https://x.com", gtmGa4Id: "GTM", googleAdsId: "a", metaAdAccountId: "m",
  metaBmId: "b", lookerStudioUrl: "l", driveFolderUrl: "d", paymentMethod: "PIX",
};
check("F1 complete", computeActivation(full).complete, true);
check("F1 empty done=0", computeActivation(undefined).done, 0);

// ── F2: computeChurnAlerts ───────────────────────────────────────────
const now = Date.now();
const day = 86400000;
const base = { name: "X", stage: "cliente", order: 0, history: [], createdAt: now, updatedAt: now };
const upsellVencido = { ...base, id: "u1", name: "Upsell", stage: "upsell", upsellDueAt: now - 3 * day };
const renovacao10d = { ...base, id: "r1", name: "Renov", stage: "cliente", lifecycleStage: "recurring_customer", accountData: { activeService: "Google", monthlyInvestment: 1500, renewalDate: "20/08/2026" } };
// 20/08/2026 está a ~13 dias de 07/08/2026 → alerta alta (≤30d)
const inativo = { ...base, id: "i1", name: "Inativo", stage: "cliente", lifecycleStage: "recurring_customer", createdAt: now - 60 * day, updatedAt: now - 45 * day, accountData: { activeService: "Meta", monthlyInvestment: 800 } };
const ativoOk = { ...base, id: "a1", name: "Ok", stage: "cliente", lifecycleStage: "recurring_customer", createdAt: now - 5 * day, updatedAt: now - 1 * day, accountData: { activeService: "Google", monthlyInvestment: 1500, renewalDate: "15/12/2026" }, history: [{ at: now - 1 * day, operator: "Bruno", action: "move", from: "proposta", to: "cliente" }] };
const alerts = computeChurnAlerts([upsellVencido, renovacao10d, inativo, ativoOk]);
check("F2 upsell alert", alerts.some((a) => a.key === "upsell_stale" && a.level === "critica"), true);
check("F2 renewal alert", alerts.some((a) => a.key === "renewal_due" && a.level === "alta"), true);
check("F2 inactive alert", alerts.some((a) => a.key === "inactive_30d" && a.level === "media"), true);
check("F2 ativoOk sem alerta", alerts.filter((a) => a.clientId === "a1").length, 0);
check("F2 ordenação critica antes", alerts[0].level, "critica");
check("F2 countCritical", countCritical(alerts), 2);

// ── F3: history-format ───────────────────────────────────────────────
check("F3 move label", actionLabel({ at: now, operator: "Ana", action: "move", from: "lead", to: "diagnostico" }), "Movido de Lead para Diagnóstico");
check("F3 free label", actionLabel({ at: now, operator: "Ana", action: "Novo lead criado" }), "Novo lead criado");
check("F3 delta vazio", formatHistoryDelta({ at: now, operator: "Ana", action: "move" }), null);
const d = formatHistoryDelta({ at: now, operator: "Ana", action: "move", from: "proposta", to: "cliente", delta: { closedValue: 1500 } });
check("F3 delta valor", d, "Fechado: R$ 1.500,00");

// ── F4: analytics ────────────────────────────────────────────────────
const serie = buildHistorySeries([
  { monthKey: "2026-06", mrr: 10000, activeCount: 4, totalClients: 10, newClients: 2, churned: 1, transactionalRevenue: 0 },
  { monthKey: "2026-07", mrr: 12000, activeCount: 5, totalClients: 12, newClients: 3, churned: 1, transactionalRevenue: 500 },
]);
check("F4 serie 2 linhas", serie.length, 2);
check("F4 mrrAtStart 1ª", serie[0].mrrAtStart, 10000);
check("F4 var 1ª null", serie[0].variationPct, null);
check("F4 var 2ª", serie[1].variationPct, 20);
check("F4 ltv", computeLtv(10000, 5), 200000);
check("F4 ltv sem churn", computeLtv(10000, 0), 0);

// ── F5: profitMargin ─────────────────────────────────────────────────
check("F5 margem", profitMargin(1500, 900), { amount: 600, pct: 40 });

// ── F6: buildConversionFunnel ────────────────────────────────────────
const hist = [
  { at: new Date("2026-06-05T10:00").getTime(), operator: "A", action: "move", from: "lead", to: "diagnostico" },
  { at: new Date("2026-06-10T10:00").getTime(), operator: "A", action: "move", from: "diagnostico", to: "proposta" },
  { at: new Date("2026-06-20T10:00").getTime(), operator: "A", action: "move", from: "proposta", to: "cliente" },
  { at: new Date("2026-07-01T10:00").getTime(), operator: "B", action: "move", from: "lead", to: "diagnostico" },
];
const funnel = buildConversionFunnel(hist);
check("F6 2 meses", funnel.length, 2);
const june = funnel.find((m) => m.monthKey === "2026-06");
check("F6 junho r1", june.totalR1, 1);
check("F6 junho r2", june.totalR2, 1);
check("F6 junho r2cliente", june.r2toCliente, 1);
check("F6 junho taxa r1r2", june.taxaR1R2, 100);
check("F6 junho taxa r2cliente", june.taxaR2Cliente, 100);
const july = funnel.find((m) => m.monthKey === "2026-07");
check("F6 julho r1", july.totalR1, 1);
check("F6 julho taxa r1r2", july.taxaR1R2, 0);

// ── F7: whatsapp ─────────────────────────────────────────────────────
check("F7 wa.me", buildWhatsAppLink("(11) 99999-9999", "Olá"), "https://wa.me/5511999999999?text=Ol%C3%A1");
const cli = { name: "Maria", stage: "cliente", order: 0, history: [], createdAt: now, updatedAt: now, whatsapp: "(11) 98888-7777" };
check("F7 getWhatsapp", getClientWhatsapp(cli), "11988887777");
const txt = applyTemplate("remarcacao", { client: cli, meetingText: "12/08 às 14:00" });
check("F7 template contém nome", txt.includes("Maria"), true);
check("F7 template contém data", txt.includes("12/08 às 14:00"), true);

// ── F8: calendar ─────────────────────────────────────────────────────
const cal = buildCalendarLink({ title: "Reunião Diagnóstico", start: new Date(2026, 7, 7, 14, 0), durationMin: 60 });
check("F8 action=TEMPLATE", cal.includes("action=TEMPLATE"), true);
check("F8 dates", cal.includes("dates=20260807T140000/20260807T150000"), true);
check("F8 title encodado", cal.includes("text=Reuni%C3%A3o%20Diagn%C3%B3stico"), true);
const mi = parseMeetingItem("c1", "João", "Empresa", "11999990000", "reuniao1Date", "Diagnóstico (R1)", "2026-08-10T15:30");
check("F8 parseMeetingItem dateKey", mi?.dateKey, "2026-08-10");
check("F8 parseMeetingItem timeStr", mi?.timeStr, "15:30");

// ── F9: nps ──────────────────────────────────────────────────────────
check("F9 nps", computeNps([10, 9, 8, 5]), 25);
check("F9 nps vazio", computeNps([]), 0);
check("F9 bucket 9", npsBucket(9), "promotor");
check("F9 bucket 7", npsBucket(7), "neutro");
check("F9 bucket 6", npsBucket(6), "detrator");
const stats = computeNpsStats([10, 9, 8, 5]);
check("F9 stats total", stats.total, 4);
check("F9 stats promotores", stats.promotores, 2);

// ── date-utils ───────────────────────────────────────────────────────
const parsed = parseBRDate("20/08/2026");
check("D1 parseBRDate ok", parsed && parsed.getDate() === 20 && parsed.getMonth() === 7, true);
check("D1 parseBRDate inválida", parseBRDate("31/02/2026"), null);
const days = daysUntilRenewal("20/08/2026", new Date(2026, 7, 7).getTime());
check("D1 daysUntilRenewal", days, 13);
check("D1 monthKeyOf", monthKeyOf(new Date(2026, 7, 7).getTime()), "2026-08");

// ── Fase C: history-format (timeline / actionLabel / delta) ──────────
const { STAGE_LABELS } = await jiti.import("@/lib/history-format.ts");
check("F3 STAGE_LABELS cliente pt-BR", STAGE_LABELS.cliente, "Cliente");
check("F3 actionLabel move legível", actionLabel({ action: "move", from: "lead", to: "diagnostico" }).includes("Lead para Diagnóstico"), true);
check("F3 actionLabel remarcacao legível", actionLabel({ action: "remarcacao", delta: { timeStr: "14:30" } }).includes("14:30"), true);
check("F3 actionLabel WhatsApp verbatim", actionLabel({ action: "WhatsApp: convite_r1" }), "WhatsApp: convite_r1");
check("F3 delta proposalValue visível", formatHistoryDelta({ action: "move", delta: { proposalValue: 1500 } }).includes("R$ 1.500"), true);
check("F3 delta null", formatHistoryDelta({ action: "move" }), null);

console.log(`\n${pass} passaram, ${fail} falharam`);
process.exit(fail ? 1 : 0);
