# PLANO DE IMPLEMENTAÇÃO FLORENCE — Operação & Ativação · Inteligência Comercial · Relacionamento

**Escopo:** as 9 funcionalidades escolhidas (F1–F9) em 3 categorias.
**Stack real ancorada:** Vite 8 · React 19 · TS strict · TanStack Start (SSR + Router + Query v5) · Zustand 5 · Tailwind v4 · shadcn · Turso (`@libsql/client` via `src/lib/turso.ts`) · Nitro (Cloudflare).
**Regra de ouro:** NENHUMA mudança em código funcional existente fora do escopo. Apenas adição de pontos de entrada. Em dúvida → FORA. Execução somente após aprovação (Passo 5).

---

## 1. DIAGNÓSTICO FLORENCE (estado atual, verificado no código)

| Fn | Nome | O que JÁ existe | O que FALTA |
|---|---|---|---|
| F1 | Checklist de ativação | `ClientAccountData` já coleta os 8 campos-base (websiteUrl, gtmGa4Id, googleAdsId, metaAdAccountId, metaBmId, lookerStudioUrl, driveFolderUrl, paymentMethod) na ficha técnica de `clientes.tsx` e os exibe no card (abas Geral & Mídia / IDs Técnicos) | Não há definição de "conta ativada", nem progresso visível, nem gravação de `activatedAt`, nem histórico de ativação |
| F2 | Alertas de risco de churn | `renewalDate` (string DD/MM/AAAA) e `upsellDueAt` (epoch ms) existem; fluxo de upsell grava `upsellDueAt = now + 7d` em `progresso.tsx:238` | Nenhum código consome esses campos para gerar alerta; sem noção de "última atividade"; nada avisa quando SLA estoura |
| F3 | Audit log visível | `client_history` é gravado (create/move/remarcação) e lido via `json_group_array` em `getClients`; `progresso.tsx` exibe "Histórico de Movimentações" simples dentro do `LeadDetailsModal` (max-h-44) | Não é timeline visual; não aparece na ficha de `clientes.tsx`; ações sem tradução semântica; delta não formatado |
| F4 | KPIs históricos | Dashboard calcula MRR/receita pontual/conversão **sempre em tempo real** (dashboard.tsx:76–118) | Não há snapshot mensal; não existe tabela `monthly_snapshots`; sem churn mensal, sem LTV |
| F5 | Rentabilidade por cliente | `monthlyInvestment` e `closedValue` existem (clientes.tsx:359 trata monthlyInvestment = closedValue no submit) | Não há custo estimado, nem margem, nem ranking |
| F6 | Funil ao longo do tempo | Estágios e `client_history` (from/to + `at`) existem | Nenhuma agregação de transições por mês |
| F7 | Envio real de WhatsApp | Links `wa.me` crus em `clientes.tsx:849/985` e no modal de remarcação `dashboard.tsx:1105` | Sem templates padronizados, sem modal de edição, sem rastreio de envio no history |
| F8 | Google Calendar | Reuniões R1/R2 são strings em `account_data`; `parseMeetingItem` já normaliza datas (dashboard.tsx:514) | Sem link de criação de evento; normalização duplicada dentro do dashboard (deveria virar lib) |
| F9 | NPS | — | Não existe campo, modal ou cálculo |

**Anti-alucinação (declarado):** o banco **não guarda estado histórico** do MRR. KPIs mensais (F4) e funil mensal (F6) **não são reconstruíveis para o passado** — passam a existir a partir da implementação. O snapshot do mês corrente será a linha de base. Tudo isso será visível ao usuário na UI (badge "Histórico inicia na implementação").

---

## 2. ANÁLISE MILIMÉTRICA POR FUNCIONALIDADE

### F1 — CHECKLIST DE ATIVAÇÃO (Operação & Ativação)

**Objetivo:** transformar os IDs/links já coletados em um checklist verificável de "conta rodando", com progresso visível e confirmação de ativação.

**O que VAI:**
- Checklist **derivado** de 8 campos já existentes (ZERO migração, ZERO booleano novo): site/LP, GTM/GA4, Google Ads, Conta Meta, BM, Looker, Drive, Pagamento → `done = campo preenchido`.
- Novo campo em `ClientAccountData`: `activatedAt?: number` (epoch ms) — confirmação manual de "ativação concluída".
- Chip no card de cliente: `Ativação N/8` (verde quando 8/8 + activatedAt).
- Modal `ActivationChecklistModal` (local em `clientes.tsx`): 8 itens com ✓/pendente, dica do que falta e botão "Preencher" que abre a ficha técnica na seção de IDs.
- Ao concluir (8/8 sem `activatedAt`): botão "Concluir ativação" → `confirm()` → grava `activatedAt` + history `"Ativação concluída"`.
- Registrar history em cada confirmação de item manual (somente no ato de concluir, não por item derivado).

**O que NÃO vai:** detecção real via API de GTM/GA4/Looker/Meta (é campo + confirmação manual); e-mail de boas-vindas; to-do genérico; múltiplas "etapas" livres.

**Fluxo:** operador abre card → vê chip `Ativação 3/8` → clica → modal checklist → itens pendentes mostram dica + "Preencher" → salva ficha → chip atualiza → 8/8 → botão "Concluir ativação" → confirma → toast sucesso + history.

**Funções (novas, puras, em `src/lib/activation.ts`):**
```ts
import type { ClientAccountData } from "@/lib/db";

export const ACTIVATION_ITEMS = [
  { key: "site",      label: "Site / Landing Page publicado",    field: "websiteUrl" },
  { key: "gtm",       label: "GTM / GA4 configurado",           field: "gtmGa4Id" },
  { key: "googleAds", label: "Conta Google Ads vinculada",      field: "googleAdsId" },
  { key: "metaAds",   label: "Conta de Anúncios Meta vinculada",field: "metaAdAccountId" },
  { key: "bm",        label: "Gerenciador Meta (BM) vinculado", field: "metaBmId" },
  { key: "looker",    label: "Looker Studio publicado",         field: "lookerStudioUrl" },
  { key: "drive",     label: "Pasta raiz no Drive criada",      field: "driveFolderUrl" },
  { key: "pagamento", label: "Forma de pagamento registrada",   field: "paymentMethod" },
] as const satisfies readonly { key: string; label: string; field: keyof ClientAccountData }[];

export interface ActivationItem {
  key: string; label: string; field: keyof ClientAccountData;
  done: boolean; hint: string;
}

export function computeActivation(acc?: ClientAccountData | null) {
  const items: ActivationItem[] = ACTIVATION_ITEMS.map((it) => {
    const v = acc?.[it.field];
    const done = Boolean(v && String(v).trim().length);
    return { ...it, done, hint: done ? "" : `Preencha "${it.label}" na ficha técnica` };
  });
  const done = items.filter((i) => i.done).length;
  const total = items.length;
  return { items, done, total, complete: done === total };
}
```
**Validação (F1):** repro Node — `computeActivation({ googleAdsId: "123", gtmGa4Id: "GTM-X", paymentMethod: "PIX" })` → `{ done: 3, total: 8, complete: false }`; objeto completo → `complete: true`.

**Persistência:** `activatedAt` + `nps` no `accountData` (merge completo do objeto, padrão já usado em `clientes.tsx:331`). History via `newHistory` do `updateClient` (já suportado).

**Modais (o que abre):**
- Card → chip `Ativação N/8` → **abre** `ActivationChecklistModal` (padrão `fixed inset-0 z-[110]` + ESC + scroll-lock).
- Dentro do modal → "Preencher pendências" → **abre** `EditAccountModal` (ficha técnica já existente, `clientes.tsx`).
- "Concluir ativação" → **abre** dialog de confirmação (`useDialogs().confirm`) → grava.

---

### F2 — ALERTAS DE RISCO DE CHURN (Operação & Ativação)

**Objetivo:** tornar visível o risco operacional que hoje fica oculto nos campos `upsellDueAt`, `renewalDate` e na data da última movimentação.

**O que VAI:**
- Motor puro `computeChurnAlerts(clients)` com 5 tipos e severidades:
  1. `upsell_stale` — **crítica** — `stage === "upsell"` e `upsellDueAt < now`.
  2. `renewal_due` — **alta** (≤30d) / **crítica** (vencida) — cliente ativo com `renewalDate` dentro de 30d.
  3. `inactive_30d` — **média** — cliente ativo com última movimentação (max `updatedAt`, `history[0].at`) há >30d.
  4. `missing_account` — **info** — cliente ativo sem `activeService` ou sem `monthlyInvestment`.
  5. `nps_due` — **info** — ativo há >30d sem NPS coletado (liga com F9).
- Painel "Operação em Risco" no dashboard (novo componente `ChurnAlertsPanel`): cards ordenados por severidade (crítica → info), cada um clicável → navega para `/clientes` com busca do cliente (`?q=`) e/ou abre o detalhe.
- Badge no sidebar `__root.tsx`: contador de alertas (críticos+altos) no item "Clientes V3" (mecanismo de `badge` já existe).

**O que NÃO vai:** envio automático de cobrança/WhatsApp/e-mail; predição ML; cron/notificação por horário; nova rota (painel vive no dashboard).

**Fluxo:** derivação client-side a cada render (base pequena) → lista ordenada → badge + painel → clique abre o cliente.

**Funções (novas, puras, em `src/lib/churn.ts` + `src/lib/date-utils.ts`):**
```ts
// date-utils.ts
export function parseBRDate(s: string): Date | null {
  // aceita "DD/MM/AAAA" e "DD/MM/AAAA HH:mm" → Date local; null se inválido
}
export function formatBRDate(epoch: number): string; // dd/mm/aaaa
export function daysUntilRenewal(s: string): number | null; // dias de hoje até a data (negativo = vencido)
export function daysSince(epoch: number): number;
```
```ts
// churn.ts
export type ChurnLevel = "critica" | "alta" | "media" | "info";
export interface ChurnAlert {
  clientId: string; clientName: string; level: ChurnLevel; key: string;
  title: string; detail: string;
}
const LEVEL_ORDER: Record<ChurnLevel, number> = { critica: 0, alta: 1, media: 2, info: 3 };
export function computeChurnAlerts(clients: Client[]): ChurnAlert[] { /* ... */ }
export function countCritical(alerts: ChurnAlert[]): number; // críticas + altas → badge
```
**Validação (F2):** repro Node com 4 clientes fake (upsell vencido, renovação em 10d, inativo 40d, ativo completo) → 3 alertas corretos e 0 para o ativo completo; ordenação crítica primeiro.

**Persistência:** nenhuma (tudo derivado). `renewalDate` parseado com fallback seguro (`parseBRDate` → null → sem alerta, não quebra).

**Modais:** nenhum novo — clique no card do alerta navega para `/clientes` (`navigate({ to: "/clientes", search: { q: clientName } })` — o filtro de busca em `clientes.tsx:80` já busca por nome/empresa).

---

### F3 — AUDIT LOG VISÍVEL (TIMELINE)

**Objetivo:** transformar o histórico bruto em uma timeline navegável e legível por cliente.

**O que VAI:**
- Componente novo `src/components/client-timeline.tsx`: timeline vertical (linha + dot por entrada), campos: ação traduzida, operador, data/hora completa, delta formatado, `from → to`.
- Substituir o bloco simples "Histórico de Movimentações" do `LeadDetailsModal` em `progresso.tsx` (linhas ~830-855) pelo novo componente.
- Nova aba **"Histórico"** no sub-tab do card de `clientes.tsx` (hoje: Geral & Mídia / IDs Técnicos / Contato & Notas) → reusa `client.history` (já vem via `getClients`).
- Tradução semântica das ações + rótulo humano de estágios.

**O que NÃO vai:** auditoria de usuário/login; log de visualização; editar/excluir entrada; export PDF; filtros avançados (só scroll).

**Funções (novas, puras, em `src/lib/history-format.ts`):**
```ts
import type { HistoryEntry, StageKey } from "@/lib/db";
export const STAGE_LABELS: Record<StageKey, string> = {
  lead: "Lead", diagnostico: "Diagnóstico", proposta: "Proposta",
  proposta_analise: "Proposta em análise", contrato_analise: "Contrato em análise",
  cliente: "Cliente", upsell: "Upsell", proposta_excluida: "Proposta excluída",
  proposta_recusada: "Proposta recusada",
};
export function actionLabel(h: HistoryEntry): string; // "move" → "Movido de {from} para {to}"; remarcação → "Reunião remarcada"; etc.
export function formatHistoryDelta(h: HistoryEntry): string | null; // "Proposta: R$ 1.500,00" / "SLA de upsell definida para ..." / null se sem delta legível
```
**Validação (F3):** repro Node — `actionLabel({action:"move", from:"lead", to:"diagnostico"})` → `"Movido de Lead para Diagnóstico"`; `actionLabel({action:"Novo lead criado"})` → `"Novo lead criado"`.

**Persistência:** nenhuma (leitura de `client_history` existente).

**Modais:** nenhum novo — nova aba no card existente + componente reusado no `LeadDetailsModal`.

---

### F4 — KPIs HISTÓRICOS (Inteligência Comercial)

**Objetivo:** passar de métricas "só agora" para métricas mês a mês (MRR início/fim, novos, churned, receita pontual, LTV).

**O que VAI:**
- **1 migração nova obrigatória:** tabela `monthly_snapshots` (Turso), criada com `CREATE TABLE IF NOT EXISTS` em try/catch no `server-db.ts` (padrão idempotente já usado para `account_data`).
- Server fns novas: `ensureMonthlySnapshot(monthKey)` (idempotente — captura no primeiro acesso do mês), `getMonthlySnapshots()`.
- Campos do snapshot: `{ month_key, mrr, active_count, total_clients, new_clients, churned, transactional_revenue }`.
  - `mrr` = soma `closedValue` dos ativos com `revenueType !== "transactional"` (mesma regra do dashboard.tsx:90).
  - `transactional_revenue` = soma `oneOffValue` com `oneOffAt` no mês (dashboard.tsx:96).
  - `new_clients` = `createdAt` dentro do mês.
  - `churned` = history no mês com `to_stage='proposta_recusada'` **ou** delta que marca `lifecycleStage='churned'` (clientes distintos).
- **Refatoração mínima permitida:** extrair de `getClients` um helper interno `queryAllClients()` (sem mudança de comportamento) para reuso no snapshot.
- Rota nova **`/relatorios`** (navegação sidebar "Relatórios V3", seção Fluxo Interno): cards MRR início (snapshot anterior) → fim, variação %, novos, churned, LTV; gráfico de barras mensal **sem lib nova** (padrão de divs já usado no dashboard `animate-column-grow`).
- Badge de honestidade: se há só 1 snapshot → "Histórico inicia na implementação — o snapshot deste mês é a linha de base".

**O que NÃO vai:** reconstruir passado (impossível — declarado); lib de gráfico (recharts/echarts); previsão/projeção.

**Fluxo:** dashboard e `/relatorios` chamam `ensureMonthlySnapshot("YYYY-MM")` no load (idempotente) → `/relatorios` lê `getMonthlySnapshots()` → renderiza série.

**Funções novas:**
```ts
// server-db.ts
const SNAPSHOT_DDL = `CREATE TABLE IF NOT EXISTS monthly_snapshots (
  id TEXT PRIMARY KEY, owner_id TEXT NOT NULL DEFAULT 'default-owner',
  month_key TEXT NOT NULL, mrr REAL NOT NULL DEFAULT 0,
  active_count INTEGER NOT NULL DEFAULT 0, total_clients INTEGER NOT NULL DEFAULT 0,
  new_clients INTEGER NOT NULL DEFAULT 0, churned INTEGER NOT NULL DEFAULT 0,
  transactional_revenue REAL NOT NULL DEFAULT 0, created_at TEXT NOT NULL)`;
```
```ts
// analytics.ts (pura)
export function computeLtv(mrr: number, churnRatePct: number): number {
  if (!Number.isFinite(churnRatePct) || churnRatePct <= 0) return 0;
  return mrr / (churnRatePct / 100); // regra declarada: MRR / taxa de churn
}
export interface MonthRow { monthKey: string; mrr: number; mrrAtStart: number; activeCount: number;
  totalClients: number; newClients: number; churned: number; transactionalRevenue: number; variationPct: number | null; }
export function buildHistorySeries(rows: MonthRow[]): MonthRow[]; // preenche mrrAtStart (row anterior) + variationPct
```
**Validação (F4):** repro Node de `buildHistorySeries` (variação correta, primeira linha null) + `computeLtv(10000, 5)` → `200000`; `computeLtv(10000, 0)` → `0`. tsc + dev server HTTP 200 em `/relatorios`.

**Persistência:** tabela nova (única migração do plano). Rollback: DROP TABLE (não afeta dados de clientes).

**Modais:** nenhum (é rota).

---

### F5 — RENTABILIDADE POR CLIENTE (Inteligência Comercial)

**Objetivo:** expor margem por conta (receita − custo operacional estimado).

**O que VAI:**
- Campo de configuração **"Custo operacional estimado por cliente (R$/mês)"** no `settings-store.ts` (localStorage, padrão `0`). Exibido em `configuracoes.tsx` com nota "Usado no cálculo de margem dos relatórios".
- Receita da conta = `accountData.monthlyInvestment || closedValue` (mesma fonte do MRR).
- Função pura `profitMargin(revenue, cost)` → `{ amount, pct }`.
- Chip no card de cliente: `Margem R$X/mês · Y%` (só para ativos; sem custo configurado → nota "Configure o custo em Configurações").
- Seção "Rentabilidade" em `/relatorios`: ranking por margem (desc), com receita, custo, margem R$ e %.

**O que NÃO vai:** importar custos reais; folha/contabilidade; margem por campanha.

**Funções novas (em `analytics.ts`):**
```ts
export function profitMargin(revenue: number, cost: number): { amount: number; pct: number } {
  const amount = revenue - cost;
  const pct = revenue > 0 ? (amount / revenue) * 100 : 0;
  return { amount, pct };
}
```
**Validação (F5):** repro Node — `profitMargin(1500, 900)` → `{ amount: 600, pct: 40 }`.

**Persistência:** só settings local (nenhuma coluna).

**Modais:** nenhum novo.

---

### F6 — FUNIS DE CONVERSÃO AO LONGO DO TEMPO (Inteligência Comercial)

**Objetivo:** taxa por estágio (R1→R2→Cliente) por mês.

**O que VAI:**
- Agregação pura `buildConversionFunnel(clients, history)`: para cada mês (a partir da implementação), conta transições de `client_history` (from→to) e taxa.
- Métricas por mês: `r1→r2` (diagnostico→proposta), `r2→cliente` (proposta→cliente), `lead→cliente` geral, `taxaR1R2`, `taxaR2Cliente`, `conversaoGeral`.
- Visual em `/relatorios`: tabela mensal com as 3 taxas + barras de proporção.

**O que NÃO vai:** funil por origem (não há dado de origem); por operador; benchmark.

**Anti-alucinação:** movimentos de clientes atuais anteriores ao sistema podem não ter entradas → taxa "parcial". Nota na UI: "Funil considera movimentos registrados no sistema".

**Funções novas (em `analytics.ts`):**
```ts
export interface ConversionMonth {
  monthKey: string; r1toR2: number; r2toCliente: number; leadToCliente: number;
  totalR1: number; totalR2: number; taxaR1R2: number; taxaR2Cliente: number; conversaoGeral: number;
}
export function buildConversionFunnel(history: HistoryEntry[]): ConversionMonth[]; // agrupa por "YYYY-MM" do at
```
**Validação (F6):** repro Node com history fake de 2 meses → agrupamento e taxas corretos; mês sem movimentos ausente da série.

**Persistência:** nenhuma nova (derivado de `client_history`).

---

### F7 — ENVIO REAL DE WHATSAPP (Relacionamento)

**Objetivo:** padronizar e rastrear o contato via WhatsApp, saindo dos links crus.

**O que VAI:**
- `src/lib/whatsapp.ts` (pura): `getClientWhatsapp(client)` (prioriza `client.whatsapp`, fallback `accountData.interlocutorWhatsapp`), `buildWhatsAppLink(phone, text)`, e `WHATSAPP_TEMPLATES` com 7 templates: `remarcacao`, `convite_r1`, `convite_r2`, `ativacao`, `upsell`, `renovacao`, `nps` — cada `build(client, ctx)` produz o texto pré-preenchido (nome, empresa, data/hora formatada via `formatBRDate`).
- Componente compartilhado **`src/components/whatsapp-modal.tsx`** (padrão de modal do projeto): select de template → textarea editável (valor = template aplicado) → botão "Abrir no WhatsApp" (gera `wa.me` com o texto, nova aba) → botão "Registrar envio" (grava `history` `action: "WhatsApp: {templateKey}"`) → `notify` sucesso.
- Substituir o **link cru** do modal de remarcação (dashboard.tsx:1105) pelo botão que **abre** o `WhatsAppModal` com template `remarcacao` pré-selecionado e dados do meeting.
- Substituir os links crus do card de `clientes.tsx` (849/985) por botão "WhatsApp" que abre o modal (template por contexto).

**O que NÃO vai (V1, declarado):** API WhatsApp Business (exige credencial/conta real — sem credencial no projeto); envio automático agendado; mídia; confirmação de entrega/leitura; envio em massa. **V2 documentada** em ADR + `docs/whatsapp-v2.md` (passos de OAuth/API quando houver credencial). A palavra "real" aqui = o operador finaliza o envio no WhatsApp com texto padronizado e o sistema **registra** o envio.

**Funções novas:**
```ts
export function getClientWhatsapp(c: Client): string {
  const raw = c.whatsapp || c.accountData?.interlocutorWhatsapp || "";
  return raw.replace(/\D/g, "");
}
export function buildWhatsAppLink(phone: string, text: string): string {
  return `https://wa.me/55${phone.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
}
```
**Validação (F7):** repro Node — `buildWhatsAppLink("(11) 99999-9999", "Olá")` → `https://wa.me/5599999999999?text=Ol%C3%A1`; template `remarcacao` gera texto com a data formatada corretamente.

**Persistência:** history entries via `updateClient.newHistory`.

**Modais (o que abre):** card de cliente → botão WhatsApp → **abre** `WhatsAppModal`. Modal de remarcação → botão "Enviar no WhatsApp" → **abre** `WhatsAppModal`. Nenhum modal é aberto **por** outro — o WhatsAppModal é overlay topo (z-120) sobre a remarcação (z-120 também ok, abre por cima; fechar o whatsapp retorna à remarcação). ESC fecha apenas o topo.

---

### F8 — GOOGLE CALENDAR (Relacionamento)

**Objetivo:** com um clique, levar R1/R2 para a agenda real.

**O que VAI:**
- `src/lib/meeting-utils.ts` (pura): **extrair** `parseMeetingItem` + tipos `NormalizedMeeting` do dashboard.tsx (linhas ~496–563) para a lib, e adicionar `buildCalendarLink({ title, start, durationMin, details })` → `https://calendar.google.com/calendar/render?action=TEMPLATE&text=...&dates=YYYYMMDDTHHMMSS/YYYYMMDDTHHMMSS&details=...` (conta do usuário logada, sem OAuth).
- Botão "Adicionar ao calendário" no card do meeting no kanban do dashboard e ao lado do WhatsApp no modal de remarcação (data já normalizada por `parseMeetingItem`).
- Botão no card de `clientes.tsx` (R1/R2 quando existirem) e no `LeadDetailsModal` de `progresso.tsx`.
- Registro opcional: botão "Registrar" → history `"Evento criado no Google Calendar: R1"`.

**O que NÃO vai (V1, declarado):** OAuth/sync 2-way real (buscar eventos do cliente, webhooks, push). Sem credencial Google no projeto. **V2 documentada** em ADR + `docs/google-calendar-v2.md`.

**Fluxo:** botão → abre aba nova com o formulário de criação do Google Calendar já preenchido → usuário confirma lá → opcional "Registrar".

**Funções novas:**
```ts
export function buildCalendarLink(o: {
  title: string; start: Date; durationMin?: number; details?: string;
}): string {
  const fmt = (d: Date) => `${d.getFullYear()}${String(d.getMonth()+1).padStart(2,"0")}${String(d.getDate()).padStart(2,"0")}T${String(d.getHours()).padStart(2,"0")}${String(d.getMinutes()).padStart(2,"0")}00`;
  const end = new Date(o.start.getTime() + (o.durationMin ?? 60) * 60000);
  const p = new URLSearchParams({
    action: "TEMPLATE", text: o.title,
    dates: `${fmt(o.start)}/${fmt(end)}`,
  });
  if (o.details) p.set("details", o.details);
  return `https://calendar.google.com/calendar/render?${p.toString()}`;
}
```
**Validação (F8):** repro Node — link contém `action=TEMPLATE`, `dates=20260807T140000/20260807T150000`, `text` codificado. tsc após extração do `parseMeetingItem` (dashboard continua compilando).

**Persistência:** history opcional.

**Modais:** nenhum novo (ações diretas em aba nova).

---

### F9 — NPS / PESQUISA DE SATISFAÇÃO (Relacionamento)

**Objetivo:** medir satisfação pós-primeiro mês.

**O que VAI:**
- Campo novo em `ClientAccountData`: `nps?: { score: number; comment?: string; at: number } | null`.
- Modal `NpsModal` (local em `clientes.tsx`): seletor 0–10 (botões/badge), campo opcional "Comentário", "Registrar NPS".
- Funções puras `nps.ts`: `npsBucket(score)` (detrator 0–6, neutro 7–8, promotor 9–10), `computeNps(results)` → `(promotores − detratores)/total×100` (0 se vazio).
- Gatilho: alerta `nps_due` (F2) para ativo >30d sem NPS → CTA abre o NpsModal.
- `history`: `"NPS registrado: 9"`.
- Painel em `/relatorios`: NPS médio (média dos scores) + distribuição promotor/neutro/detrator + NPS calculado, com badge "Amostra pequena" quando < 5 respostas.

**O que NÃO vai:** envio automático de pesquisa; integração Typeform/forms; NPS mensal recorrente (único por cliente, "pós-primeiro mês", como pedido).

**Funções novas (em `src/lib/nps.ts`):**
```ts
export type NpsBucket = "promotor" | "neutro" | "detrator";
export function npsBucket(score: number): NpsBucket {
  if (score >= 9) return "promotor";
  if (score >= 7) return "neutro";
  return "detrator";
}
export function computeNps(results: number[]): number {
  if (!results.length) return 0;
  const p = results.filter((s) => s >= 9).length;
  const d = results.filter((s) => s <= 6).length;
  return Math.round(((p - d) / results.length) * 100);
}
```
**Validação (F9):** repro Node — `computeNps([10, 9, 8, 5])` → `25`; `computeNps([])` → `0`; `npsBucket(7)` → `"neutro"`.

**Persistência:** `accountData.nps` (merge completo do objeto no `updateClient`).

**Modais (o que abre):** card → botão "NPS" → **abre** `NpsModal`; painel de alertas → alerta `nps_due` → CTA abre o mesmo `NpsModal`. Fecha com ESC/backdrop.

---

## 3. PLANO DE IMPLEMENTAÇÃO (fases + código proposto + validação)

### FASE A — Fundações (tipos + libs puras) · *depende de: nada*
- **Trabalho:**
  - `db.ts`: adicionar `activatedAt?: number` e `nps?: { score: number; comment?: string; at: number } | null` em `ClientAccountData`.
  - Criar libs puras: `date-utils.ts`, `activation.ts`, `churn.ts`, `whatsapp.ts`, `meeting-utils.ts` (extração de `parseMeetingItem` do dashboard), `history-format.ts`, `nps.ts`, `analytics.ts`.
- **Arquivos:** `src/lib/db.ts`, `src/lib/{date-utils,activation,churn,whatsapp,meeting-utils,history-format,nps,analytics}.ts`, `src/routes/dashboard.tsx` (trocar import do parseMeetingItem para a lib — comportamento idêntico).
- **Código proposto:** blocos das seções F1–F9 acima.
- **Validação:** repro Node de cada função pura (cenários das seções) — TDD antes da UI. `tsc --noEmit` exit 0.

### FASE B — Persistência & Server (snapshots) · *depende de: A*
- **Trabalho:**
  - `server-db.ts`: `SNAPSHOT_DDL` + `ensureMonthlySnapshot` (idempotente) + `getMonthlySnapshots`; extrair `queryAllClients()` de `getClients` (sem mudança de comportamento).
  - `use-turso.ts`: hooks `useEnsureMonthlySnapshot` + `useMonthlySnapshots`.
- **Arquivos:** `src/lib/server-db.ts`, `src/hooks/use-turso.ts`.
- **Código proposto:**
  ```ts
  export const ensureMonthlySnapshot = createServerFn({ method: "POST" })
    .validator((monthKey: string) => monthKey)
    .handler(async ({ data: monthKey }) => {
      await turso.execute(SNAPSHOT_DDL);
      const ex = await turso.execute({
        sql: "SELECT id FROM monthly_snapshots WHERE owner_id = 'default-owner' AND month_key = ?",
        args: [monthKey],
      });
      if (ex.rows.length) return { captured: false };
      const clients = await queryAllClients(); // helper extraído de getClients
      // mrr / active_count / total_clients / transactional_revenue / new_clients / churned (regras da F4)
      await turso.execute({
        sql: "INSERT INTO monthly_snapshots (id, owner_id, month_key, mrr, active_count, total_clients, new_clients, churned, transactional_revenue, created_at) VALUES (?, 'default-owner', ?, ?, ?, ?, ?, ?, ?, ?)",
        args: [generateId(), monthKey, mrr, activeCount, total, newClients, churned, txRevenue, new Date().toISOString()],
      });
      return { captured: true };
    });
  ```
- **Validação:** tsc; repro Node do SQL (DDL idempotente 2× → sem erro; INSERT único por month_key); dev server sem regressão nas 6 rotas existentes.

### FASE C — Operação & Ativação (UI) · *depende de: A*
- **Trabalho:**
  - `clientes.tsx`: chip `Ativação N/8` no card → `ActivationChecklistModal`; "Concluir ativação" grava `activatedAt` + history; aba "Histórico" usa `ClientTimeline`.
  - `progresso.tsx`: substituir bloco de histórico do `LeadDetailsModal` por `ClientTimeline`.
  - `dashboard.tsx`: painel `ChurnAlertsPanel` + seção "Operação em Risco".
  - `__root.tsx`: badge de alertas no item "Clientes V3".
  - Novos: `src/components/client-timeline.tsx`.
- **Arquivos:** `src/routes/{clientes,progresso,dashboard}.tsx`, `src/routes/__root.tsx`, novo `src/components/client-timeline.tsx`.
- **Código proposto:** componentes com o padrão de modal do projeto (`fixed inset-0 z-[110]` + ESC + scroll-lock + backdrop), reutilizando `glass-card`, `btn-gold`, `input-field`, `useDialogs`.
- **Validação:** dev server; chip atualiza ao salvar ficha (8/8); concluir ativação grava history; aba Histórico lista entradas; painel de alertas ordena severidades e navega.

### FASE D — Relacionamento (WhatsApp + Calendar + NPS) · *depende de: A*
- **Trabalho:**
  - Novo `src/components/whatsapp-modal.tsx`; substituir links crus em `clientes.tsx` (849/985) e no modal de remarcação `dashboard.tsx:1105`.
  - Botões "Adicionar ao calendário" (kanban + remarcação + card + LeadDetailsModal) usando `buildCalendarLink`.
  - `clientes.tsx`: `NpsModal` + botão NPS no card.
- **Arquivos:** `src/routes/{clientes,dashboard,progresso}.tsx`, novos `src/components/whatsapp-modal.tsx`.
- **Validação:** dev server; template pré-preenchido e editável; link `wa.me` correto; "Registrar envio" grava history; link do calendar abre formulário preenchido; NPS salva e aparece no relatório (após Fase E).

### FASE E — Inteligência Comercial (rota /relatorios) · *depende de: B, C (nps/rentabilidade), D (nps)*
- **Trabalho:**
  - Nova rota `src/routes/relatorios.tsx`: KPIs históricos (F4) + funil mensal (F6) + rentabilidade (F5) + NPS (F9); chama `ensureMonthlySnapshot` no load; badge de honestidade quando série = 1 mês.
  - `settings-store.ts` + `configuracoes.tsx`: campo "Custo operacional estimado por cliente".
  - `__root.tsx`: item "Relatórios V3" no `NAV_INTERNO` + `ROUTE_TITLES`.
- **Arquivos:** novo `src/routes/relatorios.tsx`, `src/lib/stores/settings-store.ts`, `src/routes/configuracoes.tsx`, `src/routes/__root.tsx`.
- **Validação:** dev server HTTP 200 em `/relatorios`; séries renderizam; ranking por margem correto; NPS painel correto; navegação sidebar ativa.

### FASE F — QA final (Passo 6) · *depende de: todas*
- **Trabalho:** `tsc --noEmit`; eslint cirúrgico nas linhas novas (ignorar issues pré-existentes); `vite build`; dev server com HTTP 200 nas rotas (7 agora); repros Node re-rodados; checklist da seção 4.
- **Arquivos:** todos os tocados.
- **Validação:** todos os itens do checklist de QA verdes.

---

## RISCOS E MITIGAÇÕES
| Risco | Impacto | Mitigação |
|---|---|---|
| `renewalDate` é string livre ("DD/MM/AAAA" ou inválida) | Alerta de renovação errado | `parseBRDate` com fallback → null → sem alerta (nunca quebra) |
| `updateClient` substitui `account_data` inteiro quando não há patch de reunião | Novos campos (activatedAt/nps) se perderem | Sempre propagar o objeto completo do `accountData` no patch (padrão de `clientes.tsx:331`) |
| Snapshots futuros são os únicos confiáveis | Usuário pode achar que o passado foi reconstruído | Badge "Histórico inicia na implementação" na UI |
| Sem credenciais de WhatsApp/Google | Prometer "envio real/sync" impossível | V1 honesta (link + template + registro) declarada; V2 documentada em ADRs |
| Extração do `parseMeetingItem` quebrar o dashboard | Kanban de reuniões com regressão | Trocar import mantendo assinatura idêntica; tsc + dev server validam |
| Dados históricos incompletos (funiL) | Taxas parciais | Nota na UI "considera movimentos registrados no sistema" |

## DEPENDÊNCIAS EXTERNAS
- **Nenhuma** para V1. WhatsApp e Google Calendar permanecem como links (sem API/credencial). Documentação de V2 é parte do entregável (`docs/whatsapp-v2.md`, `docs/google-calendar-v2.md` + ADRs).

## SUPOSIÇÕES ASSUMIDAS (registradas)
- `activatedAt` é confirmação manual quando o checklist chega a 8/8 (não auto-set no 8º campo).
- Custo operacional por cliente é um valor médio configurável localmente (não há dado real de custo).
- NPS é único por cliente ("pós-primeiro mês"); resposta posterior sobrescreve.
- O snapshot do mês corrente ao ser implantado será a linha de base dos relatórios.
- Histórico de movimentos já gravado permanece legível; funil/f4 só agregam o que existe.

---

## 4. CHECKLIST DE VALIDAÇÃO E QA

**Automático:**
- [ ] `tsc --noEmit` exit 0
- [ ] `vite build` sem erro
- [ ] eslint cirúrgico: 0 issues nas linhas novas (pré-existentes ignoradas)
- [ ] Repro Node F1 `computeActivation` (3/8 e 8/8)
- [ ] Repro Node F2 `computeChurnAlerts` (4 cenários + ordenação)
- [ ] Repro Node F3 `actionLabel` (move e texto livre)
- [ ] Repro Node F4 `buildHistorySeries` + `computeLtv`
- [ ] Repro Node F5 `profitMargin(1500, 900) = {600, 40}`
- [ ] Repro Node F6 `buildConversionFunnel` (2 meses)
- [ ] Repro Node F7 `buildWhatsAppLink` + template `remarcacao`
- [ ] Repro Node F8 `buildCalendarLink` (dates/text corretos)
- [ ] Repro Node F9 `computeNps([10,9,8,5])=25`, `npsBucket(7)="neutro"`
- [ ] Dev server HTTP 200: `/`, `/dashboard`, `/progresso`, `/clientes`, `/escopos`, `/templates`, `/relatorios`

**Manual:**
- [ ] F1: chip no card reflete ficha → concluir ativação grava history + toast
- [ ] F2: badge no sidebar soma críticas+altas; painel ordena; clique navega para o cliente
- [ ] F3: aba "Histórico" no card e timeline no LeadDetailsModal mostram ação/operador/data/delta traduzidos
- [ ] F4: `/relatorios` mostra o snapshot do mês; badge de honestidade visível com 1 mês
- [ ] F5: ranking por margem; chip no card
- [ ] F6: tabela de funil por mês com taxas
- [ ] F7: modal WhatsApp pré-preenche template; "Abrir" gera wa.me correto; "Registrar" grava history
- [ ] F8: botão calendar abre formulário Google preenchido; "Registrar" grava history
- [ ] F9: NPS 0–10 salva em accountData; alerta `nps_due` CTA abre o modal; painel de NPS no relatório
- [ ] Nenhuma regressão visual nos fluxos existentes (kanban, remarcação, ficha técnica)
